
/* =========================================================
   MR CO-ORDINATION DAILY COACH STOCK
   FIREBASE-COACH-STOCK.JS
   VERSION 2.0 FINAL
   ---------------------------------------------------------
   DATABASE: coachStock/records
   ADMIN ONLY WRITE
   PUBLIC VIEW
   SAVE / UPDATE / MOVE / DELETE
   REALTIME / HISTORY / SEARCH
========================================================= */

import { auth, database } from "../firebase-config.js";

import {
    ref,
    get,
    set,
    push,
    update,
    remove,
    onValue
} from "https://www.gstatic.com/firebasejs/11.0.2/firebase-database.js";

import {
    onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/11.0.2/firebase-auth.js";

/* CONFIG */

const DB_PATH = "coachStock/records";

export const ADMIN_UID = "jHNrX5UaJla30nwGA48QHf87oaz2";

export const FIREBASE_STOCK_VERSION = "2.0";

/* UTILITIES */

const clean = value => String(value ?? "").trim();

export function todayDate() {
    const d = new Date();

    return [
        d.getFullYear(),
        String(d.getMonth() + 1).padStart(2, "0"),
        String(d.getDate()).padStart(2, "0")
    ].join("-");
}

export function getStatus(value) {
    const status = clean(value);

    return status.toUpperCase() === "PENDING"
        ? ""
        : status;
}

export function detentionDays(datePlaced, dateOut = "") {
    if (!datePlaced) return 0;

    const start = new Date(datePlaced + "T00:00:00");
    const end = new Date(
        (dateOut || todayDate()) + "T00:00:00"
    );

    return Math.max(
        0,
        Math.floor((end - start) / 86400000)
    );
}

/* AUTH */

export function getCurrentUser() {
    return auth.currentUser;
}

export function isAdmin() {
    return !!(
        auth.currentUser &&
        auth.currentUser.uid === ADMIN_UID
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
                admin: !!user && user.uid === ADMIN_UID
            });
        }
    });
}

/* GET RECORDS */

export async function getAllStock() {
    const snapshot = await get(ref(database, DB_PATH));

    return snapshot.exists() ? snapshot.val() : {};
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
        ref(database, `${DB_PATH}/${id}`)
    );

    return snapshot.exists()
        ? { id, ...snapshot.val() }
        : null;
}

/* REALTIME LISTENER */

export function listenCoachStock(callback) {
    return onValue(
        ref(database, DB_PATH),
        snapshot => {
            const records = snapshot.exists()
                ? snapshot.val()
                : {};

            if (typeof callback === "function") {
                callback(records);
            }
        },
        error => {
            console.error("STOCK LISTENER ERROR:", error);
        }
    );
}

/* COACH NUMBER */

export function normalizeCoachNo(value) {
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
    const records = await getAllStock();

    return Object.entries(records).some(([id, record]) => {
        if (id === excludeId) return false;

        return normalizeCoachNo(record.coachNo) === target;
    });
}

/* SAVE */

export async function firebaseSaveCoach(data) {
    requireAdmin();

    const coachNo = clean(data.coachNo).toUpperCase();
    const coachCode = clean(data.coachCode);
    const currentShop = clean(data.currentShop);
    const workshopInDate = clean(data.workshopInDate);

    if (!coachNo || !coachCode || !currentShop || !workshopInDate) {
        throw new Error("Please fill all required fields.");
    }

    if (await isDuplicateStockCoach(coachNo)) {
        throw new Error("This Coach Number already exists!");
    }

    const now = Date.now();
    const user = auth.currentUser;

    const record = {
        coachNo,
        coachCode,
        workshopInDate,
        currentShop,

        currentVisit: {
            shop: currentShop,
            datePlaced: workshopInDate,
            dateIn: workshopInDate,
            dateOut: "",
            status: getStatus(data.status),
            remarks: clean(data.remarks)
        },

        history: [],
        createdAt: now,
        createdBy: user.email || user.uid,
        updatedAt: now,
        updatedBy: user.email || user.uid,
        order: now
    };

    const newRef = push(ref(database, DB_PATH));

    await set(newRef, record);

    return {
        id: newRef.key,
        ...record
    };
}

/* UPDATE */

export async function firebaseUpdateCoach(id, data) {
    requireAdmin();

    if (!id) throw new Error("Record ID missing.");

    const recordRef = ref(database, `${DB_PATH}/${id}`);
    const snapshot = await get(recordRef);

    if (!snapshot.exists()) {
        throw new Error("Coach record not found.");
    }

    const old = snapshot.val();

    const coachNo = clean(data.coachNo || old.coachNo)
        .toUpperCase();

    if (await isDuplicateStockCoach(coachNo, id)) {
        throw new Error("Duplicate Coach Number!");
    }

    const user = auth.currentUser;

    const updated = {
        ...old,
        coachNo,
        coachCode: clean(data.coachCode || old.coachCode),

        // First entry date and current shop are preserved.
        workshopInDate: old.workshopInDate,
        currentShop: old.currentShop,

        currentVisit: {
            ...(old.currentVisit || {}),
            status: getStatus(data.status),
            remarks: clean(data.remarks)
        },

        updatedAt: Date.now(),
        updatedBy: user.email || user.uid
    };

    await update(recordRef, updated);

    return updated;
}

/* MOVE */

export async function firebaseMoveCoach(
    id,
    newShop,
    movementDate = todayDate(),
    newStatus = "",
    newRemarks = ""
) {
    requireAdmin();

    if (!id || !clean(newShop)) {
        throw new Error("Coach and New Shop are required.");
    }

    const recordRef = ref(database, `${DB_PATH}/${id}`);
    const snapshot = await get(recordRef);

    if (!snapshot.exists()) {
        throw new Error("Coach record not found.");
    }

    const old = snapshot.val();
    const oldVisit = old.currentVisit || {};

    if (newShop === old.currentShop) {
        throw new Error("Coach is already in this Shop.");
    }

    if (
        oldVisit.datePlaced &&
        movementDate < oldVisit.datePlaced
    ) {
        throw new Error(
            "Movement Date cannot be earlier than Date Placed."
        );
    }

    const user = auth.currentUser;
    const history = Array.isArray(old.history)
        ? [...old.history]
        : [];

    history.push({
        shop: old.currentShop || "",
        datePlaced: oldVisit.datePlaced || "",
        dateIn: oldVisit.dateIn || "",
        dateOut: movementDate,
        movedToShop: clean(newShop),
        status: getStatus(oldVisit.status),
        remarks: oldVisit.remarks || "",
        movedAt: Date.now(),
        movedBy: user.email || user.uid
    });

    const updated = {
        ...old,
        currentShop: clean(newShop),

        // New shop visit starts on movement date.
        currentVisit: {
            shop: clean(newShop),
            datePlaced: movementDate,
            dateIn: "",
            dateOut: "",
            status: getStatus(newStatus) ||
                getStatus(oldVisit.status),
            remarks: clean(newRemarks)
        },

        history,
        updatedAt: Date.now(),
        updatedBy: user.email || user.uid
    };

    await update(recordRef, updated);

    return updated;
}

/* DELETE */

export async function firebaseDeleteCoach(id) {
    requireAdmin();

    if (!id) throw new Error("Record ID missing.");

    const recordRef = ref(database, `${DB_PATH}/${id}`);
    const snapshot = await get(recordRef);

    if (!snapshot.exists()) {
        throw new Error("Coach record not found.");
    }

    await remove(recordRef);

    return true;
}

/* HISTORY */

export async function getStockHistory(id) {
    const record = await getStockCoach(id);

    if (!record) return [];

    return Array.isArray(record.history)
        ? record.history.slice().reverse()
        : [];
}

/* SEARCH */

export async function searchStockCoach(keyword) {
    const query = clean(keyword).toLowerCase();
    const coaches = await getAllCoaches();

    if (!query) return coaches;

    return coaches.filter(record => {
        const visit = record.currentVisit || {};

        const searchable = [
            record.coachNo,
            record.coachCode,
            record.currentShop,
            record.workshopInDate,
            visit.status,
            visit.remarks
        ].join(" ").toLowerCase();

        return searchable.includes(query);
    });
}

/* DETENTION */

export function getDetentionDays(record) {
    const visit = record?.currentVisit || {};

    return detentionDays(
        visit.datePlaced,
        visit.dateOut
    );
}

/* DATABASE STATUS */

export function listenStockDatabaseStatus(callback) {
    return onValue(
        ref(database, ".info/connected"),
        snapshot => {
            if (typeof callback === "function") {
                callback(snapshot.val() === true);
            }
        },
        error => {
            console.error("DATABASE STATUS ERROR:", error);

            if (typeof callback === "function") {
                callback(false);
            }
        }
    );
}

/* EXPORT */

export async function exportStock() {
    return getAllStock();
}

console.log(
    "MR CO-ORDINATION COACH STOCK FIREBASE VERSION 2.0 READY"
);
