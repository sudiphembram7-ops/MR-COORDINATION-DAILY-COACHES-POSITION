
/* =========================================================
   MR CO-ORDINATION DAILY COACH STOCK
   FIREBASE-COACH-STOCK.JS
   VERSION 1.0
   ---------------------------------------------------------
   DATABASE PATH: coachStock/records

   FEATURES:
   SAVE / UPDATE / DELETE / MOVE
   REALTIME LISTENER
   HISTORY
   ADMIN UID WRITE PROTECTION
   DATE PLACED / DATE OUT
   DETENTION DAYS
========================================================= */

import { database, auth } from "../firebase-config.js";

import {
    ref,
    get,
    set,
    update,
    remove,
    push,
    onValue
} from "https://www.gstatic.com/firebasejs/11.0.2/firebase-database.js";

import {
    onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/11.0.2/firebase-auth.js";

/* =========================================================
   CONFIGURATION
========================================================= */

const STOCK_PATH = "coachStock/records";
const HISTORY_PATH = "coachStock/history";

/*
 IMPORTANT:
 Replace this value with the actual authorised Admin UID.
 Use the SAME Admin UID as your existing Coach Stock system.
*/

export const ADMIN_UID = "PASTE_YOUR_ADMIN_UID_HERE";

export const FIREBASE_STOCK_VERSION = "1.0";

/* =========================================================
   UTILITIES
========================================================= */

function clean(value) {
    return String(value ?? "").trim();
}

function todayISO() {
    const d = new Date();
    const local = new Date(
        d.getTime() - d.getTimezoneOffset() * 60000
    );
    return local.toISOString().slice(0, 10);
}

function dateDiff(from, to = todayISO()) {
    if (!from) return 0;

    const a = new Date(from + "T00:00:00");
    const b = new Date(to + "T00:00:00");

    if (Number.isNaN(a.getTime()) ||
        Number.isNaN(b.getTime())) return 0;

    return Math.max(
        0,
        Math.floor((b - a) / 86400000)
    );
}

function recordPath(id) {
    return `${STOCK_PATH}/${id}`;
}

/* =========================================================
   AUTHENTICATION / PERMISSION
========================================================= */

export function getCurrentUser() {
    return auth.currentUser || null;
}

export function isAdmin() {
    const user = auth.currentUser;

    return !!(
        user &&
        ADMIN_UID !== "PASTE_YOUR_ADMIN_UID_HERE" &&
        user.uid === ADMIN_UID
    );
}

export function requireAdmin() {
    if (!auth.currentUser) {
        throw new Error("Please login first.");
    }

    if (!isAdmin()) {
        throw new Error(
            "Access denied. Only authorised Admin can modify Coach Stock."
        );
    }

    return true;
}

export function listenAuth(callback) {
    return onAuthStateChanged(auth, user => {
        if (typeof callback === "function") {
            callback({
                user,
                loggedIn: !!user,
                admin: !!user && isAdmin()
            });
        }
    });
}

/* =========================================================
   GET ALL STOCK RECORDS
========================================================= */

export async function getAllStock() {
    const snapshot = await get(ref(database, STOCK_PATH));

    if (!snapshot.exists()) return {};

    const data = snapshot.val();

    return data && typeof data === "object" ? data : {};
}

export async function getAllCoaches() {
    const records = await getAllStock();

    return Object.entries(records).map(([id, record]) => ({
        id,
        ...record
    }));
}

export async function getStockCoach(id) {
    if (!id) return null;

    const snapshot = await get(
        ref(database, recordPath(id))
    );

    if (!snapshot.exists()) return null;

    return {
        id,
        ...snapshot.val()
    };
}

/* =========================================================
   REALTIME STOCK LISTENER
========================================================= */

export function listenCoachStock(callback) {
    return onValue(
        ref(database, STOCK_PATH),
        snapshot => {
            const data = snapshot.exists()
                ? snapshot.val()
                : {};

            if (typeof callback === "function") {
                callback(data);
            }
        },
        error => {
            console.error("COACH STOCK LISTENER:", error);
        }
    );
}

/* =========================================================
   DUPLICATE CHECK
========================================================= */

function normalizeCoachNo(value) {
    return clean(value)
        .toUpperCase()
        .replace(/\s+/g, "")
        .replace(/\/C$/, "");
}

export async function isDuplicateStockCoach(
    coachNo,
    excludeId = ""
) {
    const target = normalizeCoachNo(coachNo);

    if (!target) return false;

    const records = await getAllStock();

    return Object.entries(records).some(([id, record]) => {
        if (id === excludeId) return false;

        return normalizeCoachNo(record?.coachNo) === target;
    });
}

/* =========================================================
   NORMALIZE RECORD
========================================================= */

function normalizeRecord(data, oldRecord = {}) {
    const coachNo = clean(
        data?.coachNo ?? oldRecord?.coachNo
    );

    const coachCode = clean(
        data?.coachCode ?? oldRecord?.coachCode
    );

    const currentShop = clean(
        data?.currentShop ?? oldRecord?.currentShop
    );

    const workshopInDate = clean(
        data?.workshopInDate ?? oldRecord?.workshopInDate
    );

    const oldVisit = oldRecord?.currentVisit || {};
    const inputVisit = data?.currentVisit || {};

    const firstPlaced =
        clean(oldRecord?.currentVisit?.datePlaced) ||
        clean(data?.datePlaced) ||
        workshopInDate;

    const datePlaced =
        clean(inputVisit.datePlaced) ||
        firstPlaced;

    return {
        coachNo,
        coachCode,
        currentShop,
        workshopInDate,

        currentVisit: {
            shop: currentShop,
            datePlaced,
            dateIn:
                clean(inputVisit.dateIn) ||
                clean(oldVisit.dateIn) ||
                todayISO(),
            dateOut:
                clean(inputVisit.dateOut) ||
                clean(oldVisit.dateOut),
            status:
                clean(inputVisit.status) ||
                clean(data?.status) ||
                clean(oldVisit.status),
            remarks:
                clean(inputVisit.remarks) ||
                clean(data?.remarks) ||
                clean(oldVisit.remarks)
        },

        history: Array.isArray(oldRecord.history)
            ? oldRecord.history
            : [],

        updatedAt: new Date().toISOString()
    };
}

/* =========================================================
   SAVE NEW COACH
========================================================= */

export async function firebaseSaveCoach(data) {
    requireAdmin();

    if (!clean(data?.coachNo)) {
        throw new Error("Coach Number is required.");
    }

    if (!clean(data?.coachCode)) {
        throw new Error("Coach Type is required.");
    }

    if (!clean(data?.currentShop)) {
        throw new Error("Shop is required.");
    }

    if (!clean(data?.workshopInDate)) {
        throw new Error("Workshop In Date is required.");
    }

    if (await isDuplicateStockCoach(data.coachNo)) {
        throw new Error("Coach already exists in Stock.");
    }

    const recordRef = push(ref(database, STOCK_PATH));

    const record = normalizeRecord(data);

    record.createdAt = new Date().toISOString();

    await set(recordRef, record);

    await writeHistory(
        recordRef.key,
        "SAVE",
        record
    );

    return {
        id: recordRef.key,
        ...record
    };
}

/* =========================================================
   UPDATE COACH
========================================================= */

export async function firebaseUpdateCoach(id, data) {
    requireAdmin();

    if (!id) throw new Error("Record ID missing.");

    const recordRef = ref(
        database,
        recordPath(id)
    );

    const snapshot = await get(recordRef);

    if (!snapshot.exists()) {
        throw new Error("Coach record not found.");
    }

    const oldRecord = snapshot.val();

    if (
        await isDuplicateStockCoach(
            data.coachNo || oldRecord.coachNo,
            id
        )
    ) {
        throw new Error("Duplicate Coach Number.");
    }

    const updated = normalizeRecord(data, oldRecord);

    await set(recordRef, updated);

    await writeHistory(
        id,
        "UPDATE",
        updated,
        oldRecord
    );

    return {
        id,
        ...updated
    };
}

/* =========================================================
   MOVE COACH
   Old Shop Date Out = Movement Date
   New Shop Date Placed = Movement Date
   Workshop In Date remains unchanged
========================================================= */

export async function firebaseMoveCoach(
    id,
    newShop,
    movementDate = todayISO(),
    newStatus = "",
    newRemarks = ""
) {
    requireAdmin();

    if (!id || !clean(newShop)) {
        throw new Error("Coach and New Shop are required.");
    }

    const recordRef = ref(
        database,
        recordPath(id)
    );

    const snapshot = await get(recordRef);

    if (!snapshot.exists()) {
        throw new Error("Coach not found.");
    }

    const oldRecord = snapshot.val();

    const oldVisit = {
        ...(oldRecord.currentVisit || {}),
        shop: oldRecord.currentShop || "",
        dateOut: movementDate
    };

    const history = Array.isArray(oldRecord.history)
        ? [...oldRecord.history]
        : [];

    history.push({
        ...oldVisit,
        movedAt: movementDate
    });

    const newVisit = {
        shop: clean(newShop),
        datePlaced: movementDate,
        dateIn: movementDate,
        dateOut: "",
        status: clean(newStatus),
        remarks: clean(newRemarks)
    };

    const updated = {
        ...oldRecord,
        currentShop: clean(newShop),
        currentVisit: newVisit,
        history,
        updatedAt: new Date().toISOString()
    };

    await set(recordRef, updated);

    await writeHistory(
        id,
        "MOVE",
        updated,
        oldRecord
    );

    return {
        id,
        ...updated
    };
}

/* =========================================================
   DELETE COACH
========================================================= */

export async function firebaseDeleteCoach(id) {
    requireAdmin();

    if (!id) throw new Error("Record ID missing.");

    const recordRef = ref(
        database,
        recordPath(id)
    );

    const snapshot = await get(recordRef);

    if (!snapshot.exists()) {
        throw new Error("Coach not found.");
    }

    const oldRecord = snapshot.val();

    await writeHistory(
        id,
        "DELETE",
        oldRecord
    );

    await remove(recordRef);

    return true;
}

/* =========================================================
   HISTORY
========================================================= */

async function writeHistory(
    id,
    action,
    record,
    oldRecord = null
) {
    const data = {
        recordId: id,
        action,
        coachNo: clean(record?.coachNo),
        coachCode: clean(record?.coachCode),
        currentShop: clean(record?.currentShop),
        workshopInDate: clean(record?.workshopInDate),
        currentVisit: record?.currentVisit || {},
        time: new Date().toISOString(),
        user: auth.currentUser?.uid || "UNKNOWN"
    };

    if (oldRecord) {
        data.oldShop = clean(oldRecord.currentShop);
    }

    await push(ref(database, HISTORY_PATH), data);
}

export async function getStockHistory(id = "") {
    const snapshot = await get(
        ref(database, HISTORY_PATH)
    );

    if (!snapshot.exists()) return [];

    const data = snapshot.val();

    return Object.entries(data)
        .map(([key, value]) => ({
            id: key,
            ...value
        }))
        .filter(item => !id || item.recordId === id)
        .sort((a, b) =>
            String(b.time || "").localeCompare(
                String(a.time || "")
            )
        );
}

export function listenStockHistory(callback) {
    return onValue(
        ref(database, HISTORY_PATH),
        snapshot => {
            const data = snapshot.exists()
                ? snapshot.val()
                : {};

            if (typeof callback === "function") {
                callback(data);
            }
        }
    );
}

/* =========================================================
   DETENTION DAYS
========================================================= */

export function getDetentionDays(record) {
    const placed =
        record?.currentVisit?.datePlaced ||
        record?.workshopInDate;

    return dateDiff(placed);
}

/* =========================================================
   SEARCH
========================================================= */

export async function searchStockCoach(keyword) {
    const query = clean(keyword).toLowerCase();

    const coaches = await getAllCoaches();

    if (!query) return coaches;

    return coaches.filter(coach => {
        const searchable = [
            coach.coachNo,
            coach.coachCode,
            coach.currentShop,
            coach.workshopInDate,
            coach.currentVisit?.status,
            coach.currentVisit?.remarks
        ].join(" ").toLowerCase();

        return searchable.includes(query);
    });
}

/* =========================================================
   DATABASE CONNECTION STATUS
========================================================= */

export function listenStockDatabaseStatus(callback) {
    return onValue(
        ref(database, ".info/connected"),
        snapshot => {
            if (typeof callback === "function") {
                callback(snapshot.val() === true);
            }
        },
        error => {
            console.error("STOCK DATABASE STATUS:", error);
            if (typeof callback === "function") {
                callback(false);
            }
        }
    );
}

/* =========================================================
   EXPORT
========================================================= */

export async function exportStock() {
    return getAllStock();
}

console.log(
    "MR CO-ORDINATION COACH STOCK FIREBASE VERSION 1.0 READY"
);
