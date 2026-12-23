
/* =========================================================
   MR CO-ORDINATION BOARD
   COACH STOCK + BOARD INTEGRATION
   VERSION 5.0
   COMBINED SEARCH + COACH NUMBER AUTO FORMAT
========================================================= */

import { auth, database } from "./firebase-config.js";

import {
    onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/11.0.2/firebase-auth.js";

import {
    ref,
    update,
    onValue
} from "https://www.gstatic.com/firebasejs/11.0.2/firebase-database.js";

import {
    getAllCoaches,
    firebaseSaveCoach,
    updateCoachPosition
} from "./firebase-board.js";


/* =========================================================
   DATABASE
========================================================= */

const STOCK_PATH = "coachStock/records";

let stockRecords = {};
let boardRecords = [];
let selectedCoach = null;
let integrationStarted = false;


/* =========================================================
   HELPERS
========================================================= */

function clean(value) {
    return String(value ?? "").trim();
}

function upper(value) {
    return clean(value).toUpperCase();
}

function normal(value) {
    return clean(value).toLowerCase();
}

function todayISO() {
    const d = new Date();
    const local = new Date(
        d.getTime() - d.getTimezoneOffset() * 60000
    );
    return local.toISOString().slice(0, 10);
}

function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    })[char]);
}

function displayValue(value) {
    return clean(value) || "Not Available";
}

function getHistoryList(history) {
    if (Array.isArray(history)) return [...history];

    if (history && typeof history === "object") {
        return Object.values(history);
    }

    return [];
}
/* =========================================================
   FIND STOCK RECORD BY COACH NUMBER
========================================================= */

function findStockRecord(coachNo) {

    const key = coachKey(coachNo);

    if (!key) return null;

    return Object.entries(stockRecords).find(
        ([id, record]) =>
            coachKey(record?.coachNo) === key
    ) || null;
}


/* =========================================================
   COACH IDENTITY - DUPLICATE PROTECTION
   ERXA992263 = XA992263 = XA992263/C
========================================================= */

function coachKey(value) {
    return String(value ?? "")
        .toUpperCase()
        .trim()
        .replace(/\s+/g, "")
        .replace(/\/C$/i, "")
        .replace(/^(SER|SW|NR|ER|NE|WR|SR|EC|NW|SC|NF|ECO|SE)/i, "");
}

/* =========================================================
   PREFIX-FREE BOARD COACH NUMBER
========================================================= */

function formatBoardCoachNo(item) {
    let coachNo = coachKey(item?.coachNo || "");

    if (isLHB(item)) {
        coachNo = coachNo.replace(/\/C$/i, "") + "/C";
    }

    return coachNo;
}

/* =========================================================
   COACH TYPE AND BOARD NUMBER FORMAT
========================================================= */

function getCoachType(item) {
    const record = item?.record || {};

    return upper(
        record.coachCode ||
        item?.coachCode ||
        record.coachType ||
        item?.coachType ||
        ""
    );
}

function isLHB(item) {
    return getCoachType(item).startsWith("L");
}
function isICF(item) {
    return getCoachType(item).includes("ICF");
}




/* =========================================================
   STOCK OPTIONS
========================================================= */

function getStockShops() {
    return [...new Set(
        Object.values(stockRecords)
            .map(record => clean(record?.currentShop))
            .filter(Boolean)
    )].sort();
}

function getStockStatuses() {
    return [...new Set(
        Object.values(stockRecords)
            .map(record => clean(record?.currentVisit?.status))
            .filter(Boolean)
    )].sort();
}


window.getStockCoachMatches = function (typedNumber) {

    const query = coachKey(typedNumber);

    if (query.length < 3) return [];

    return Object.entries(stockRecords)
        .filter(([id, record]) => {

            const number = coachKey(record?.coachNo);

            return number.startsWith(query);
        })
        .slice(0, 15)
        .map(([id, record]) => ({
            id,
            coachNo: record.coachNo || "",
            coachCode:
                record.coachCode ||
                record.coachType ||
                "",
            coachType:
                record.coachType ||
                record.coachCode ||
                "",
            status:
                record.currentVisit?.status ||
                record.status ||
                "",
            classification:
                record.currentShop ||
                record.currentVisit?.shop ||
                ""
        }));
};



/* =========================================================
   STYLES
========================================================= */

function installStyles() {

    if (document.getElementById("stockBoardIntegrationCSS")) {
        return;
    }

    const style = document.createElement("style");
    style.id = "stockBoardIntegrationCSS";

    style.textContent = `

    #stockBoardPanel {
        background:#fff;
        border:1px solid #cbd5e1;
        border-radius:14px;
        padding:18px;
        margin:18px 0;
        color:#26364b;
        box-sizing:border-box;
        width:100%;
    }

    #stockBoardPanel h2 {
        font-size:clamp(20px,4vw,30px);
        margin:0 0 16px;
    }

    #stockBoardSearch {
        width:100%;
        box-sizing:border-box;
        padding:15px;
        border:2px solid #bbb;
        border-radius:10px;
        font-size:17px;
    }

    #stockBoardSelection {
        font-weight:bold;
        margin:15px 0;
    }

    #stockBoardResults {
        max-height:450px;
        overflow-y:auto;
    }

    .stock-board-result {
        padding:12px;
        margin:8px 0;
        border:1px solid #d5dce5;
        border-radius:9px;
        background:#f8fafc;
        color:#26364b;
    }

    .stock-board-result.selected {
        border:2px solid #2675d8;
        background:#e9f2ff;
    }

    .stock-result-info {
        font-size:14px;
        line-height:1.8;
        margin-bottom:9px;
    }

    .stock-result-coachno {
        display:inline-block;
        border:0;
        background:transparent;
        color:#075fc7;
        font-size:17px;
        font-weight:bold;
        text-decoration:underline;
        cursor:pointer;
        padding:0;
    }

    .stock-result-actions {
        display:flex;
        gap:8px;
        flex-wrap:wrap;
    }

    .stock-result-actions button {
        padding:10px 14px;
        border:0;
        border-radius:7px;
        cursor:pointer;
        font-weight:bold;
    }

    .stock-details-button {
        background:#1769aa;
        color:white;
    }

    .stock-select-button {
        background:#16834b;
        color:white;
    }

    #changeStockShopBtn {
        display:none;
        padding:13px 18px;
        border:0;
        border-radius:9px;
        background:#7c3aed;
        color:white;
        font-weight:bold;
        cursor:pointer;
        margin:8px 0 14px;
        width:100%;
        font-size:15px;
    }

    #coachDetailsModal,
    #coachMoveModal,
    #stockShopChangeModal {
        position:fixed;
        inset:0;
        z-index:1000005;
        background:rgba(15,23,42,.75);
        display:flex;
        align-items:center;
        justify-content:center;
        padding:12px;
        box-sizing:border-box;
    }

    #coachDetailsBox,
    #coachMoveBox,
    #stockShopChangeBox {
        background:white;
        color:#26364b;
        width:100%;
        max-width:680px;
        max-height:92vh;
        overflow-y:auto;
        border-radius:16px;
        padding:20px;
        box-sizing:border-box;
    }

    .coach-details-heading {
        display:flex;
        align-items:center;
        justify-content:space-between;
        gap:10px;
        margin-bottom:18px;
    }

    #closeCoachDetails,
    #closeCoachMove {
        border:0;
        border-radius:8px;
        padding:11px 17px;
        background:#c62828;
        color:white;
        font-weight:bold;
        cursor:pointer;
    }

    .coach-detail-card {
        border:1px solid #dbe2ea;
        border-radius:10px;
        padding:13px;
        margin:10px 0;
        background:#f8fafc;
    }

    .coach-detail-row {
        display:flex;
        justify-content:space-between;
        gap:12px;
        padding:9px 0;
        border-bottom:1px solid #e2e8f0;
        font-size:14px;
    }

    .coach-detail-row:last-child {
        border-bottom:0;
    }

    .coach-detail-row strong {
        text-align:right;
        overflow-wrap:anywhere;
    }

    .coach-history-item {
        border-left:4px solid #2675d8;
        background:#f1f5f9;
        padding:12px;
        margin:10px 0;
        border-radius:6px;
        font-size:14px;
        line-height:1.7;
    }

    #coachMoveBox label,
    #stockShopChangeBox label {
        display:block;
        font-weight:bold;
        margin:15px 0 7px;
    }

    #coachMoveBox select,
    #coachMoveBox input,
    #coachMoveBox textarea,
    #stockShopChangeBox select,
    #stockShopChangeBox input,
    #stockShopChangeBox textarea {
        width:100%;
        box-sizing:border-box;
        padding:13px;
        border:1px solid #cbd5e1;
        border-radius:9px;
        font-size:16px;
        background:white;
        color:#26364b;
    }

    #coachMoveBox textarea,
    #stockShopChangeBox textarea {
        min-height:85px;
        resize:vertical;
    }

    #coachMoveButtons,
    #stockShopChangeButtons {
        display:flex;
        gap:10px;
        margin-top:20px;
    }

    #coachMoveButtons button,
    #stockShopChangeButtons button {
        flex:1;
        padding:14px 10px;
        border:0;
        border-radius:9px;
        font-weight:bold;
        cursor:pointer;
    }

    #confirmCoachMove {
        background:#16834b;
        color:white;
    }

    #cancelStockShopChange {
        background:#64748b;
        color:white;
    }

    #confirmStockShopChange {
        background:#7c3aed;
        color:white;
    }

    `;

    document.head.appendChild(style);
}
function installSearchCardStyles() {
    if (document.getElementById("modernSearchCardCSS")) return;

    const style = document.createElement("style");
    style.id = "modernSearchCardCSS";

    style.textContent = `
    #stockBoardResults {
        max-height:none;
        overflow:visible;
        padding:12px 2px;
        background:#f8fbff;
    }

    .stock-results-header {
        display:flex;
        justify-content:space-between;
        align-items:center;
        padding:22px;
        background:linear-gradient(110deg,#1682ff,#0645d9);
        color:white;
        border-radius:15px 15px 0 0;
        font-size:22px;
        font-weight:900;
    }

    .stock-results-count {
        background:white;
        color:#0870ed;
        padding:11px 16px;
        border-radius:30px;
        font-size:14px;
    }

    .stock-modern-card {
        background:white;
        border:2px solid #c8dcff;
        border-radius:25px;
        padding:22px;
        margin:12px 0;
        box-shadow:0 5px 15px rgba(20,80,150,.08);
    }

    .stock-modern-top {
        display:flex;
        align-items:center;
        gap:12px;
        margin-bottom:22px;
    }

    .stock-train-icon {
        width:72px;
        height:72px;
        border-radius:50%;
        background:#e7f0ff;
        display:flex;
        justify-content:center;
        align-items:center;
        font-size:37px;
        flex-shrink:0;
    }

    .stock-modern-number {
        flex:1;
        min-width:0;
    }

    .stock-modern-number small {
        display:block;
        color:#666;
        font-size:14px;
    }

    .stock-modern-number strong {
        display:block;
        color:#0870ed;
        font-size:clamp(22px,5vw,34px);
        overflow-wrap:anywhere;
    }

    .stock-found-badge {
        background:#0875ff;
        color:white;
        padding:11px 13px;
        border-radius:30px;
        font-weight:bold;
        font-size:12px;
    }

    .stock-modern-info {
        display:grid;
        grid-template-columns:repeat(3,minmax(0,1fr));
        background:#edf4ff;
        border-radius:16px;
        padding:17px 7px;
        gap:3px;
    }

    .stock-modern-info > div {
        min-width:0;
        padding:5px 7px;
        border-right:2px solid #d9e2ef;
    }

    .stock-modern-info > div:last-child {
        border-right:0;
    }

    .stock-modern-info small {
        display:block;
        color:#606975;
        font-size:12px;
    }

    .stock-modern-info strong {
        display:block;
        margin-top:7px;
        color:#242b33;
        font-size:14px;
        overflow-wrap:anywhere;
    }

    .stock-modern-info .stock-position {
        color:#0870ed;
    }

    .stock-modern-status {
        display:flex;
        justify-content:space-between;
        align-items:center;
        gap:8px;
        background:#dcf8e9;
        color:#168653;
        padding:15px 18px;
        margin-top:15px;
        border-radius:15px;
        font-weight:900;
        font-size:18px;
    }

    .stock-modern-status strong {
        background:#198956;
        color:white;
        padding:11px 18px;
        border-radius:10px;
        font-size:15px;
    }

    @media(max-width:420px) {
        .stock-modern-card {padding:15px}
        .stock-train-icon {width:58px;height:58px;font-size:30px}
        .stock-modern-info {padding:12px 4px}
        .stock-modern-info > div {padding:4px}
        .stock-modern-info small {font-size:10px}
        .stock-modern-info strong {font-size:12px}
        .stock-found-badge {padding:9px;font-size:11px}
    }
    `;

    document.head.appendChild(style);
}

/* =========================================================
   FIND N SHOP SECTION
========================================================= */

function findNShopContainer() {

    const candidates = [
        ...document.querySelectorAll("h1,h2,h3,h4,h5,div,span")
    ];

    const heading = candidates.find(element =>
        element.children.length === 0 &&
        upper(element.textContent) === "N SHOP"
    );

    if (!heading) return null;

    let parent = heading.parentElement;

    while (parent && parent !== document.body) {
        if (parent.querySelector("table")) return parent;
        parent = parent.parentElement;
    }

    return heading.parentElement;
}


/* =========================================================
   CREATE SEARCH PANEL
========================================================= */

function createPanel() {

    if (document.getElementById("stockBoardPanel")) return;

    const panel = document.createElement("section");
    panel.id = "stockBoardPanel";

    panel.innerHTML = `
        <h2>Search Coach - Board & Stock</h2>

        <input
            id="stockBoardSearch"
            type="search"
            placeholder="Search Coach Number / Coach Code..."
            autocomplete="off"
        >

        <div id="stockBoardSelection">No Coach Selected</div>

        <button id="changeStockShopBtn" type="button">
            CHANGE STOCK SHOP
        </button>

        <div id="stockBoardResults"></div>
    `;

    const shopContainer = findNShopContainer();

    if (shopContainer?.parentElement) {
        shopContainer.parentElement.insertBefore(panel, shopContainer);
    } else {
        const firstTable = document.querySelector("table");

        if (firstTable?.parentElement) {
            firstTable.parentElement.insertBefore(panel, firstTable);
        } else {
            document.body.prepend(panel);
        }
    }

    document.getElementById("stockBoardSearch")
        .addEventListener("input", () => {

            selectedCoach = null;

            document.getElementById("stockBoardSelection")
                .textContent = "No Coach Selected";

            document.getElementById("changeStockShopBtn")
                .style.display = "none";

            showResults();
        });

    document.getElementById("changeStockShopBtn")
        .addEventListener("click", () => {
            if (selectedCoach) {
                openStockOnlyShopModal(selectedCoach);
            }
        });
}




/* =========================================================
   COMBINED LIST - ONE COACH ONE CARD
   STOCK + BOARD DUPLICATE MERGE
========================================================= */

function getCombinedList() {

    const combined = new Map();

    // FIRST: STOCK RECORDS
    Object.entries(stockRecords).forEach(([id, record]) => {

        const key = coachKey(record?.coachNo);

        if (!key) return;

        // If duplicate Stock record exists, keep one card.
        const existing = combined.get(key);

        if (existing) {

            // Keep the first useful Stock record.
            if (
                !existing.record?.currentShop &&
                record?.currentShop
            ) {
                existing.id = id;
                existing.record = record;
                existing.stockCoachNo = record.coachNo || "";
                existing.shop = record.currentShop || "";
                existing.status =
                    record.currentVisit?.status ||
                    record.status ||
                    "";
            }

            return;
        }

        combined.set(key, {

            source: "STOCK",
            displaySource: "STOCK",

            id,

            // Prefix-free display number
            coachNo: key,

            stockCoachNo: record?.coachNo || "",

            coachCode:
                record?.coachCode ||
                record?.coachType ||
                "",

            coachType:
                record?.coachType ||
                record?.coachCode ||
                "",

            status:
                record?.currentVisit?.status ||
                record?.status ||
                "",

            shop: record?.currentShop || "",

            record
        });
    });


    // SECOND: BOARD RECORDS
    boardRecords.forEach(coach => {

        const key = coachKey(coach?.coachNo);

        if (!key) return;

        const existing = combined.get(key);

        if (existing) {

            // STOCK + BOARD = ONE CARD
            existing.source = "BOARD";
            existing.displaySource = "BOARD + STOCK";

            existing.boardSource = true;

            existing.boardCoachNo = coach.coachNo || "";
            existing.coachNo = key;

            existing.line = coach.line || "";
            existing.position = coach.position || "";

            existing.coachCode =
                coach.coachCode ||
                existing.coachCode;

            existing.coachType =
                coach.coachType ||
                existing.coachType;

            existing.boardRecord = coach;

        } else {

            // BOARD ONLY
            combined.set(key, {

                ...coach,

                source: "BOARD",
                displaySource: "BOARD",

                coachNo: key,
                boardCoachNo: coach.coachNo || "",

                boardRecord: coach
            });
        }
    });

    return [...combined.values()];
}

/* =========================================================
   SEARCH RESULTS
========================================================= */

function showResults() {
    const input = document.getElementById("stockBoardSearch");
    const results = document.getElementById("stockBoardResults");

    if (!input || !results) return;

    const query = normal(input.value);
const coachQuery = coachKey(input.value);
    results.innerHTML = "";

    if (!query) return;

    
const matches = getCombinedList().filter(item => {

    const searchable = [
        item.coachNo,
        item.stockCoachNo,
        item.boardCoachNo,
        item.coachCode,
        item.coachType,
        item.status,
        item.shop,
        item.line,
        item.position,
        item.displaySource
    ].map(normal).join(" ");

    // Normal text search
    if (searchable.includes(query)) {
        return true;
    }

    // Prefix-free Coach Number search
    const numberFields = [
        item.coachNo,
        item.stockCoachNo,
        item.boardCoachNo
    ];

    return numberFields.some(number => {
        const key = coachKey(number);

        return key && (
            key.includes(coachQuery) ||
            coachQuery.includes(key)
        );
    });
});

    const header = document.createElement("div");
    header.className = "stock-results-header";
    header.innerHTML = `
        <span>SEARCH RESULTS</span>
        <span class="stock-results-count">
            ${matches.length} FOUND
        </span>
    `;
    results.appendChild(header);

    if (!matches.length) {
        const empty = document.createElement("p");
        empty.textContent = "No Coach Found.";
        results.appendChild(empty);
        return;
    }

    matches.slice(0, 100).forEach(item => {
        const stockEntry = findStockRecord(item.coachNo);
        const stock = stockEntry ? stockEntry[1] : null;

        const board = item.boardRecord ||
            (item.source === "BOARD" ? item : null);

        const shop =
            stock?.currentShop ||
            stock?.currentVisit?.shop ||
            item.shop ||
            "-";

        const position = board
            ? `${board.line || "-"} / ${board.position || "-"}`
            : "NOT ON BOARD";

        const coachType =
            stock?.coachType ||
            stock?.coachCode ||
            item.coachType ||
            item.coachCode ||
            "-";

        const status =
            stock?.currentVisit?.status ||
            stock?.status ||
            item.status ||
            "NOT AVAILABLE";

        const card = document.createElement("div");
        card.className = "stock-modern-card";

        card.innerHTML = `
            <div class="stock-modern-top">
                <div class="stock-train-icon">🚆</div>

                <div class="stock-modern-number">
                    <small>COACH NUMBER</small>
                    <strong>${escapeHTML(item.coachNo)}</strong>
                </div>

                <span class="stock-found-badge">FOUND</span>
            </div>

            <div class="stock-modern-info">
                <div>
                    <small>SHOP</small>
                    <strong>${escapeHTML(shop)}</strong>
                </div>

                <div>
                    <small>LINE/POSITION</small>
                    <strong class="stock-position">
                        ${escapeHTML(position)}
                    </strong>
                </div>

                <div>
                    <small>COACH TYPE</small>
                    <strong>${escapeHTML(coachType)}</strong>
                </div>
            </div>

            <div class="stock-modern-status">
                <span>STATUS</span>
                <strong>${escapeHTML(status)}</strong>
            </div>

            <div class="stock-result-actions" style="margin-top:15px">
                <button type="button" class="stock-details-button">
                    VIEW DETAILS
                </button>

                <button type="button" class="stock-select-button">
                    SELECT COACH
                </button>
            </div>
        `;

        card.querySelector(".stock-details-button").onclick =
            () => openCoachDetails(item);

        card.querySelector(".stock-select-button").onclick = () => {
            selectedCoach = item;

            document.getElementById("stockBoardSelection")
                .textContent = `Selected: ${item.coachNo}`;

            document.querySelectorAll(".stock-modern-card")
                .forEach(el => el.style.borderColor = "#c8dcff");

            card.style.borderColor = "#16834b";

            document.getElementById("changeStockShopBtn")
                .style.display =
                findStockRecord(item.coachNo) ? "block" : "none";
        };

        results.appendChild(card);
    });
}


/* =========================================================
   DETAILS POPUP
========================================================= */

function detailRow(label, value) {
    return `
        <div class="coach-detail-row">
            <span>${escapeHTML(label)}</span>
            <strong>${escapeHTML(displayValue(value))}</strong>
        </div>
    `;
}

function openCoachDetails(item) {

    const stockEntry = findStockRecord(item.coachNo);
    const stock = stockEntry ? stockEntry[1] : null;

    const visit = stock?.currentVisit || {};

    const currentShop =
        stock?.currentShop ||
        visit.shop ||
        item.shop ||
        "";

    const shopInDate =
        visit.dateIn ||
        visit.datePlaced ||
        stock?.workshopInDate ||
        "";

    const shopOutDate =
        visit.dateOut ||
        stock?.dateOut ||
        "";

    const status =
        visit.status ||
        stock?.status ||
        item.status ||
        "";

    const remarks =
        visit.remarks ||
        stock?.remarks ||
        "";

    const history = getHistoryList(stock?.history);

    const historyHTML = history.length
        ? history.slice().reverse().map((entry, index) => `
            <div class="coach-history-item">
                <strong>Previous Visit ${history.length - index}</strong><br>
                Shop: ${escapeHTML(displayValue(
                    entry?.shop || entry?.currentShop
                ))}<br>
                Shop In: ${escapeHTML(displayValue(
                    entry?.dateIn || entry?.datePlaced
                ))}<br>
                Shop Out: ${escapeHTML(displayValue(entry?.dateOut))}<br>
                Status: ${escapeHTML(displayValue(entry?.status))}<br>
                Remarks: ${escapeHTML(displayValue(entry?.remarks))}
            </div>
        `).join("")
        : "<p>No Previous Shop History Available.</p>";

    const modal = document.createElement("div");
    modal.id = "coachDetailsModal";

    modal.innerHTML = `
        <div id="coachDetailsBox">

            <div class="coach-details-heading">
                <h2>COACH DETAILS</h2>
                <button id="closeCoachDetails" type="button">CLOSE</button>
            </div>

            <div class="coach-detail-card">

                ${detailRow("Coach Number", item.coachNo)}

                ${detailRow("Stock Coach Number", item.stockCoachNo)}

                ${detailRow(
                    "Coach Code",
                    item.coachCode || item.coachType
                )}

                ${detailRow("Source", item.displaySource || item.source)}

                ${detailRow(
                    "Board Position",
                    item.source === "BOARD"
                        ? `${item.line || "-"} / ${item.position || "-"}`
                        : "Not on Board"
                )}

                ${detailRow("Current Shop", currentShop)}
                ${detailRow("Shop In Date", shopInDate)}
                ${detailRow("Shop Out Date", shopOutDate)}
                ${detailRow("Status", status)}
                ${detailRow("Remarks", remarks)}

            </div>

            <h3>PREVIOUS SHOP HISTORY</h3>
            ${historyHTML}

            ${
                stock
                    ? `<p style="color:#16834b;font-weight:bold">
                        Coach Stock record found.
                       </p>`
                    : `<p style="color:#b45309;font-weight:bold">
                        No matching Coach Stock record found.
                       </p>`
            }

        </div>
    `;

    document.body.appendChild(modal);

    modal.querySelector("#closeCoachDetails").onclick =
        () => modal.remove();

    modal.addEventListener("click", event => {
        if (event.target === modal) modal.remove();
    });
}


/* =========================================================
   STOCK ONLY SHOP CHANGE
   Updates ONLY coachStock/records/<id>
========================================================= */

function openStockOnlyShopModal(item) {

    const stockEntry = findStockRecord(item.coachNo);

    if (!stockEntry) {
        alert("No matching Coach Stock record found.");
        return;
    }

    const [stockId, record] = stockEntry;

    const currentVisit = record.currentVisit || {};

    const currentShop =
        clean(record.currentShop || currentVisit.shop);

    const shops = getStockShops();

    const statuses = [
        ...new Set([
            ...getStockStatuses(),
            "IN SHOP",
            "UNDER REPAIR",
            "WAITING",
            "COMPLETED",
            "OUT"
        ])
    ];

    const shopOptions = shops.map(shop => `
        <option value="${escapeHTML(shop)}"
            ${upper(shop) === upper(currentShop) ? "selected" : ""}>
            ${escapeHTML(shop)}
        </option>
    `).join("");

    const statusOptions = statuses.map(status => `
        <option value="${escapeHTML(status)}"
            ${upper(status) === upper(currentVisit.status) ? "selected" : ""}>
            ${escapeHTML(status)}
        </option>
    `).join("");

    const modal = document.createElement("div");
    modal.id = "stockShopChangeModal";

    modal.innerHTML = `
        <div id="stockShopChangeBox">

            <h2>CHANGE STOCK SHOP</h2>

            <p>
                Coach Number:
                <strong>${escapeHTML(item.coachNo)}</strong>
            </p>

            <p>
                Current Shop:
                <strong>${escapeHTML(currentShop || "Not Available")}</strong>
            </p>

            <p style="color:#b45309;font-size:13px">
                This operation changes Coach Stock only.
                Board Position will remain unchanged.
            </p>

            <label>NEW SHOP</label>
            <select id="stockShopNewShop">
                <option value="">Select New Shop</option>
                ${shopOptions}
            </select>

            <label>SHOP CHANGE DATE</label>
            <input id="stockShopChangeDate" type="date" value="${todayISO()}">

            <label>STATUS</label>
            <select id="stockShopChangeStatus">
                <option value="">Select Status</option>
                ${statusOptions}
            </select>

            <label>REMARKS</label>
            <textarea id="stockShopChangeRemarks">${escapeHTML(
                currentVisit.remarks || record.remarks || ""
            )}</textarea>

            <div id="stockShopChangeButtons">
                <button id="cancelStockShopChange" type="button">CANCEL</button>
                <button id="confirmStockShopChange" type="button">
                    CONFIRM CHANGE
                </button>
            </div>

        </div>
    `;

    document.body.appendChild(modal);

    modal.querySelector("#cancelStockShopChange").onclick =
        () => modal.remove();

    modal.addEventListener("click", event => {
        if (event.target === modal) modal.remove();
    });

    modal.querySelector("#confirmStockShopChange").onclick =
        async () => {

            const newShop = clean(
                modal.querySelector("#stockShopNewShop").value
            );

            const movementDate = clean(
                modal.querySelector("#stockShopChangeDate").value
            );

            const status = clean(
                modal.querySelector("#stockShopChangeStatus").value
            );

            const remarks = clean(
                modal.querySelector("#stockShopChangeRemarks").value
            );

            if (!newShop || !movementDate) {
    alert("Please select New Shop and Date.");
    return;
}

            if (upper(newShop) === upper(currentShop)) {
                alert("Please select a different Shop.");
                return;
            }

            const button =
                modal.querySelector("#confirmStockShopChange");

            button.disabled = true;
            button.textContent = "PLEASE WAIT...";

            try {

                const oldHistory = getHistoryList(record.history);

                oldHistory.push({
                    ...currentVisit,
                    shop: currentVisit.shop || currentShop,
                    dateOut: movementDate,
                    movementType: "STOCK SHOP CHANGED",
                    recordedAt: new Date().toISOString()
                });

                const newVisit = {
                    shop: newShop,
                    datePlaced: movementDate,
                    dateIn: movementDate,
                    dateOut: "",
                    status,
                    remarks
                };

                // STOCK PATH ONLY. DO NOT UPDATE BOARD.
                await update(
                    ref(database, `${STOCK_PATH}/${stockId}`),
                    {
                        currentShop: newShop,
                        currentVisit: newVisit,
                        history: oldHistory,
                        updatedAt: new Date().toISOString(),
                        updatedBy: "Board - Stock Shop Change"
                    }
                );

                alert(
                    `Coach ${item.coachNo} Stock Shop changed successfully.\n` +
                    `New Shop: ${newShop}\n\n` +
                    "Board Position has NOT been changed."
                );

                modal.remove();

                await refreshBoard();
                showResults();

            } catch (error) {

                console.error("Stock Shop Change Error:", error);

                alert(
                    "Stock Shop Change failed: " +
                    (error.message || "Unknown error")
                );

                button.disabled = false;
                button.textContent = "CONFIRM CHANGE";
            }
        };
}


/* =========================================================
   BOARD POSITION
========================================================= */

function getTargetPosition(element) {

    const cell = element.closest("td[id]");

    if (!cell) return null;

    const id = cell.id;
    const separator = id.lastIndexOf("_");

    if (separator < 1) return null;

    return {
        cell,
        line: id.slice(0, separator),
        position: id.slice(separator + 1)
    };
}


/* =========================================================
   STOCK MOVEMENT UPDATE
========================================================= */

async function updateStockMovement(
    stockId,
    record,
    newShop,
    movementDate,
    status,
    remarks
) {

    const oldVisit = record.currentVisit || {};
    const oldHistory = getHistoryList(record.history);

    oldHistory.push({
        ...oldVisit,
        shop: oldVisit.shop || record.currentShop || "",
        dateOut: movementDate,
        movementType: "MOVED FROM BOARD",
        recordedAt: new Date().toISOString()
    });

    const newVisit = {
        shop: newShop,
        datePlaced: movementDate,
        dateIn: movementDate,
        dateOut: "",
        status,
        remarks
    };

    await update(
        ref(database, `${STOCK_PATH}/${stockId}`),
        {
            currentShop: newShop,
            currentVisit: newVisit,
            history: oldHistory,
            updatedAt: new Date().toISOString(),
            updatedBy: "Board Movement"
        }
    );
}


/* =========================================================
   MOVE / SWAP MODAL
========================================================= */

function openMoveModal(item, target) {

    const sourceEntry = findStockRecord(item.coachNo);

    if (!sourceEntry) {
        alert(
            "This Coach is not found in Coach Stock. " +
            "Stock Movement cannot be updated."
        );
        return;
    }

    const [stockId, record] = sourceEntry;

    const shops = getStockShops();

    const statuses = getStockStatuses().length
        ? getStockStatuses()
        : ["IN SHOP", "UNDER REPAIR", "WAITING", "COMPLETED", "OUT"];

    const shopOptions = shops.map(shop => `
        <option value="${escapeHTML(shop)}">
            ${escapeHTML(shop)}
        </option>
    `).join("");

    const statusOptions = statuses.map(status => `
        <option value="${escapeHTML(status)}">
            ${escapeHTML(status)}
        </option>
    `).join("");

    const modal = document.createElement("div");
    modal.id = "coachMoveModal";

    modal.innerHTML = `
        <div id="coachMoveBox">

            <div style="display:flex;justify-content:space-between;align-items:center">
                <h2>MOVE COACH</h2>
                <button id="closeCoachMove" type="button">CLOSE</button>
            </div>

            <h3>Coach: ${escapeHTML(item.coachNo)}</h3>

            <p>
                Current Shop:
                <strong>${escapeHTML(record.currentShop || "-")}</strong>
            </p>

            <label>NEW SHOP</label>
            <select id="moveNewShop">
                <option value="">Select New Shop</option>
                ${shopOptions}
            </select>

            <label>MOVEMENT DATE</label>
            <input id="moveDate" type="date" value="${todayISO()}">

            <label>STATUS</label>
            <select id="moveStatus">
                <option value="">Select Status</option>
                ${statusOptions}
            </select>

            <label>REMARKS</label>
            <textarea id="moveRemarks" placeholder="Enter remarks"></textarea>

            <div id="coachMoveButtons">
                <button id="confirmCoachMove" type="button">
                    CONFIRM MOVEMENT
                </button>
            </div>

        </div>
    `;

    document.body.appendChild(modal);

    modal.querySelector("#closeCoachMove").onclick =
        () => modal.remove();

    modal.addEventListener("click", event => {
        if (event.target === modal) modal.remove();
    });

    modal.querySelector("#confirmCoachMove").onclick =
        async () => {

            const newShop = clean(
                modal.querySelector("#moveNewShop").value
            );

            const movementDate = clean(
                modal.querySelector("#moveDate").value
            );

            const status = clean(
                modal.querySelector("#moveStatus").value
            );

            const remarks = clean(
                modal.querySelector("#moveRemarks").value
            );

            if (!newShop || !movementDate) {
    alert("Please select New Shop and Date.");
    return;
}

            if (upper(newShop) === upper(record.currentShop)) {
                alert("Please select a different Shop.");
                return;
            }

            const button =
                modal.querySelector("#confirmCoachMove");

            button.disabled = true;
            button.textContent = "PLEASE WAIT...";

            try {

                const targetCoach = boardRecords.find(coach =>
                    clean(coach.line) === target.line &&
                    clean(coach.position) === target.position
                );

                let swappedStockEntry = null;

                if (targetCoach) {

                    swappedStockEntry =
                        findStockRecord(targetCoach.coachNo);

                    if (!swappedStockEntry) {
                        throw new Error(
                            "Target Coach has no matching Stock record. " +
                            "Swap cancelled to protect Stock data."
                        );
                    }
                }

                const result = await updateCoachPosition(
                    item.line,
                    item.position,
                    target.line,
                    target.position
                );

                await updateStockMovement(
                    stockId,
                    record,
                    newShop,
                    movementDate,
                    status,
                    remarks
                );

                if (result?.action === "SWAP" && swappedStockEntry) {

                    const [otherId, otherRecord] =
                        swappedStockEntry;

                    const otherShop = record.currentShop || "";

                    if (otherShop) {
                        await updateStockMovement(
                            otherId,
                            otherRecord,
                            otherShop,
                            movementDate,
                            otherRecord.currentVisit?.status || "IN SHOP",
                            "Swapped position on Board"
                        );
                    }
                }

                alert(
                    result?.action === "SWAP"
                        ? "Coach positions swapped. Board and Stock updated."
                        : "Coach moved. Board and Stock updated."
                );

                modal.remove();

                selectedCoach = null;

                document.getElementById("stockBoardSelection")
                    .textContent = "No Coach Selected";

                document.getElementById("changeStockShopBtn")
                    .style.display = "none";

                await refreshBoard();
                showResults();

            } catch (error) {

                console.error("Movement error:", error);

                alert(
                    "Movement error: " +
                    (error.message || "Unknown error")
                );

                button.disabled = false;
                button.textContent = "CONFIRM MOVEMENT";
            }
        };
}



/* =========================================================
   ENTRY / MOVE COACH
========================================================= */

async function enterOrMoveCoach(target) {

    if (!selectedCoach) return;

    const item = selectedCoach;

    if (item.source === "STOCK") {

        const record = item.record || {};

        const existingBoardCoach = boardRecords.find(coach =>
            coachKey(coach.coachNo) === coachKey(item.coachNo)
        );

        if (existingBoardCoach) {
            alert(
                "This Coach is already on Board at " +
                existingBoardCoach.line + " / " +
                existingBoardCoach.position
            );
            return;
        }

        if (typeof window.openStockCoachEntryModal !== "function") {
            console.error("openStockCoachEntryModal is missing.");
            alert("Board Entry Modal function not found. Check board.js.");
            return;
        }

        const coachType =
            record.coachType ||
            record.coachCode ||
            item.coachType ||
            item.coachCode ||
            "";

        const status =
            record.currentVisit?.status ||
            record.status ||
            "";

        const entryData = {
            line: target.line,
            position: target.position,
            coachNo: formatBoardCoachNo(item),
            coachType,
            status
        };

        console.log("OPENING STOCK COACH ENTRY:", entryData);

        window.openStockCoachEntryModal(entryData);

        return;
    }

    if (
        clean(item.line) === target.line &&
        clean(item.position) === target.position
    ) {
        alert("This is already the Coach's position.");
        return;
    }

    openMoveModal(item, target);
}

/* =========================================================
   EMPTY CELL - COACH SELECTION POPUP
========================================================= */

function openCellCoachPicker(target) {

    const oldModal = document.getElementById("cellCoachPicker");
    if (oldModal) oldModal.remove();

    const modal = document.createElement("div");
    modal.id = "cellCoachPicker";

    modal.style.cssText = `
        position:fixed;
        inset:0;
        z-index:1000020;
        background:rgba(0,0,0,.75);
        display:flex;
        align-items:center;
        justify-content:center;
        padding:12px;
        box-sizing:border-box;
    `;

    modal.innerHTML = `
        <div style="
            width:100%;
            max-width:520px;
            max-height:90vh;
            overflow:auto;
            background:white;
            color:#26364b;
            border-radius:15px;
            padding:18px;
            box-sizing:border-box;
        ">

            <h2 style="margin-top:0">
                SELECT COACH
            </h2>

            <p>
                Destination:
                <strong>${escapeHTML(target.line)}
                / ${escapeHTML(target.position)}</strong>
            </p>

            <input
                id="cellStockSearch"
                type="search"
                placeholder="Search Coach Number / Coach Code"
                style="
                    width:100%;
                    padding:14px;
                    border:2px solid #bbb;
                    border-radius:9px;
                    box-sizing:border-box;
                    font-size:16px;
                "
            >

            <div id="cellStockList"
                style="margin-top:12px;max-height:45vh;overflow:auto">
            </div>

            <button id="cellNewCoachEntry"
                type="button"
                style="
                    width:100%;
                    padding:15px;
                    margin-top:14px;
                    border:0;
                    border-radius:9px;
                    background:#0870ed;
                    color:white;
                    font-weight:bold;
                    font-size:16px;
                ">
                + NEW COACH ENTRY
            </button>

            <button id="cellPickerClose"
                type="button"
                style="
                    width:100%;
                    padding:13px;
                    margin-top:9px;
                    border:0;
                    border-radius:9px;
                    background:#64748b;
                    color:white;
                    font-weight:bold;
                ">
                CANCEL
            </button>

        </div>
    `;

    document.body.appendChild(modal);

    const search = modal.querySelector("#cellStockSearch");
    const list = modal.querySelector("#cellStockList");

    function renderStockList() {

        const query = normal(search.value);

        list.innerHTML = "";

        const entries = Object.entries(stockRecords)
            .filter(([id, record]) => {

                const coachNo = record?.coachNo || "";

                if (!coachKey(coachNo)) return false;

                // Do not show Coaches already on Board
                const alreadyOnBoard = boardRecords.some(coach =>
                    coachKey(coach.coachNo) === coachKey(coachNo)
                );

                if (alreadyOnBoard) return false;

                const searchable = [
                    coachNo,
                    record?.coachCode,
                    record?.coachType,
                    record?.currentShop,
                    record?.currentVisit?.status
                ].map(normal).join(" ");

                return searchable.includes(query);
            });

        if (!entries.length) {
            list.innerHTML = `
                <p style="padding:15px;text-align:center">
                    No available Coach found.
                </p>
            `;
            return;
        }

        entries.slice(0, 100).forEach(([id, record]) => {

            const coachNo = record.coachNo || "";

            const card = document.createElement("div");

            card.style.cssText = `
                padding:13px;
                margin:8px 0;
                border:1px solid #cbd5e1;
                border-radius:9px;
                background:#f8fafc;
            `;

            const info = document.createElement("div");

            info.innerHTML = `
                <strong style="font-size:17px;color:#075fc7">
                    ${escapeHTML(coachNo)}
                </strong>
                <div style="font-size:13px;line-height:1.8">
                    Coach Code: ${escapeHTML(
                        record.coachCode || record.coachType || "-"
                    )}
                    <br>
                    Current Shop: ${escapeHTML(
                        record.currentShop || "-"
                    )}
                    <br>
                    Status: ${escapeHTML(
                        record.currentVisit?.status || "-"
                    )}
                </div>
            `;

            const button = document.createElement("button");

            button.type = "button";
            button.textContent = "SELECT THIS COACH";

            button.style.cssText = `
                width:100%;
                padding:11px;
                margin-top:9px;
                background:#16834b;
                color:white;
                border:0;
                border-radius:7px;
                font-weight:bold;
            `;

            button.onclick = () => {

                const coachType =
                    record.coachType ||
                    record.coachCode ||
                    "";

                const status =
                    record.currentVisit?.status ||
                    record.status ||
                    "";

                const entryData = {
                    line: target.line,
                    position: target.position,
                    coachNo: formatBoardCoachNo({
                        coachNo,
                        coachType,
                        coachCode: record.coachCode,
                        record
                    }),
                    coachType,
                    status
                };

                if (
                    typeof window.openStockCoachEntryModal !== "function"
                ) {
                    alert("Board Entry Modal function not found.");
                    return;
                }

                modal.remove();

                window.openStockCoachEntryModal(entryData);
            };

            card.append(info, button);
            list.appendChild(card);
        });
    }

    search.addEventListener("input", renderStockList);

    modal.querySelector("#cellNewCoachEntry").onclick = () => {

        if (
            typeof window.openStockCoachEntryModal !== "function"
        ) {
            alert("Board Entry Modal function not found.");
            return;
        }

        modal.remove();

        window.openStockCoachEntryModal({
            line: target.line,
            position: target.position,
            coachNo: "",
            coachType: "",
            status: ""
        });
    };

    modal.querySelector("#cellPickerClose").onclick =
        () => modal.remove();

    modal.addEventListener("click", event => {
        if (event.target === modal) modal.remove();
    });

    renderStockList();

    setTimeout(() => search.focus(), 100);
}


/* =========================================================
   POSITION CLICK
========================================================= */



function installPositionClick() {

    if (window.stockBoardPositionClickInstalled) return;

    window.stockBoardPositionClickInstalled = true;

    document.addEventListener("click", async event => {

        const clickedCell = event.target.closest("td[id]");

        if (!clickedCell) return;

        const id = clickedCell.id;
        const separator = id.lastIndexOf("_");

        if (separator < 1) return;

        const target = {
            cell: clickedCell,
            line: id.slice(0, separator),
            position: id.slice(separator + 1)
        };

        const occupiedCoach = boardRecords.find(coach =>
            clean(coach.line).toUpperCase() === target.line.toUpperCase() &&
            clean(coach.position).toUpperCase() === target.position.toUpperCase()
        );

        // Selected Coach from Search Panel:
        // MOVE / SWAP
        if (selectedCoach) {

            event.preventDefault();
            event.stopPropagation();
            event.stopImmediatePropagation();

            try {
                await enterOrMoveCoach(target);
            } catch (error) {
                console.error("Coach Move Error:", error);
                alert(error.message || "Coach Move Failed");
            }

            return;
        }

        // Empty Cell:
        // Open Stock Coach Selection Popup
        if (!occupiedCoach) {

            event.preventDefault();
            event.stopPropagation();
            event.stopImmediatePropagation();

            openCellCoachPicker(target);

            return;
        }

        // Occupied Cell:
        // Allow existing Board Edit Popup
        return;

    }, true);

    console.log("BOARD CELL COACH PICKER INSTALLED");
}

/* =========================================================
   REFRESH BOARD
========================================================= */

async function refreshBoard() {

    try {
        boardRecords = await getAllCoaches() || [];
    } catch (error) {
        console.error("Board refresh error:", error);
    }
}


/* =========================================================
   STOCK REALTIME LISTENER
========================================================= */

function startStockListener() {

    onValue(
        ref(database, STOCK_PATH),

        snapshot => {

            stockRecords = snapshot.exists()
                ? snapshot.val()
                : {};

            showResults();
        },

        error => {

            console.error("Stock Listener Error:", error);

            alert(
                "Coach Stock could not be loaded. " +
                "Please check Firebase Database Rules."
            );
        }
    );
}


/* =========================================================
   BOARD REALTIME LISTENER
========================================================= */

function startBoardListener() {

    onValue(
        ref(database, "coachBoard"),

        async () => {

            await refreshBoard();
            showResults();
        },

        error => {
            console.error("Board Listener Error:", error);
        }
    );
}

/* =========================================================
   BOARD LINE → COACH STOCK CLASSIFICATION
========================================================= */

const BOARD_STOCK_LINE_MAP = {
    "L9": "LIFTING BAY:POH:NON LHB",
    "L10": "LIFTING BAY:POH:NON LHB",

    "F9": "CORROSION:POH:M SHOP",
    "F10": "CORROSION:POH:M SHOP",
    "J5": "CORROSION:POH:M SHOP",

    "M2": "CORROSION:POH:M SHOP",
    "M3": "CORROSION:POH:M SHOP",
    "M4": "CORROSION:POH:M SHOP",
    "M5": "CORROSION:POH:M SHOP",

    "F1": "CORROSION:POH:CR SHOP",
    "F2": "CORROSION:POH:CR SHOP",
    "F3": "CORROSION:POH:CR SHOP",
    "F4": "CORROSION:POH:CR SHOP",
    "F5": "CORROSION:POH:CR SHOP",
    "F6": "CORROSION:POH:CR SHOP",
    "F7": "CORROSION:POH:CR SHOP",
    "F8": "CORROSION:POH:CR SHOP",

    "J1": "CORROSION:POH:L-SHOP",
    "J2": "CORROSION:POH:L-SHOP"
};

const SCR_STOCK_LINES = [
    "SCR21", "SCR22", "SCR15", "SCR16",
    "SCR18", "SCR19", "SCR13", "SCR14",
    "SCR11", "SCR12", "F11", "J6"
];

const N_STOCK_LINES = [
    "N2", "N3", "N5", "N7", "N8"
];
const SCR_LINES = new Set([
    "SCR21", "SCR22", "SCR15", "SCR16",
    "SCR18", "SCR19", "SCR13", "SCR14",
    "SCR11", "SCR12", "F11", "J6"
]);

const N_LINES = new Set([
    "N2", "N3", "N5", "N7", "N8"
]);

function getAutomaticStockClassification(line, coachType) {
    const shop = String(line || "").trim().toUpperCase();
    const type = String(coachType || "").trim().toUpperCase();

    if (["L9", "L10"].includes(shop)) {
        return "LIFTING BAY:POH:NON LHB";
    }

    if (["F9", "F10", "J5", "M2", "M3", "M4", "M5"].includes(shop)) {
        return "CORROSION:POH:M SHOP";
    }

    if (/^F[1-8]$/.test(shop)) {
        return "CORROSION:POH:CR SHOP";
    }

    if (["J1", "J2"].includes(shop)) {
        return "CORROSION:POH:L-SHOP";
    }

    if (SCR_LINES.has(shop) && type) {
        return type.includes("AC")
            ? "CORROSION:POH:SCR AC"
            : "CORROSION:POH:SCR NAC";
    }

    if (N_LINES.has(shop) && type) {
        return type.startsWith("L")
            ? "PAINT:POH:LHB"
            : "PAINT:POH:NON LHB";
    }

    return null;
}

function getBoardStockClassification(line, choice = "") {

    const key = upper(line);
    const selected = upper(choice);

    if (BOARD_STOCK_LINE_MAP[key]) {
        return BOARD_STOCK_LINE_MAP[key];
    }

    if (SCR_STOCK_LINES.includes(key)) {

        if (
            selected === "CORROSION:POH:SCR NAC" ||
            selected === "CORROSION:POH:SCR AC"
        ) {
            return selected;
        }

        return "";
    }

    if (N_STOCK_LINES.includes(key)) {

        if (
            selected === "PAINT:POH:LHB" ||
            selected === "PAINT:POH:NON LHB"
        ) {
            return selected;
        }

        return "";
    }

    return null;
}

window.getBoardStockClassification =
    getBoardStockClassification;


/* =========================================================
   STOCK SYNC AFTER SUCCESSFUL BOARD OPERATION
========================================================= */

window.syncCoachStockFromBoard = async function ({
    coachNo,
    line,
    classification = "",
    movementDate = todayISO(),
    status = "",
    remarks = "",
    movementType = "BOARD CLASSIFICATION"
}) {
    const newShop = getBoardStockClassification(
        line,
        classification
    );

    // Unmapped line: preserve existing Stock Shop
    if (newShop === null) {
        return {
            success: true,
            skipped: true,
            reason: "UNMAPPED LINE"
        };
    }

    if (!newShop) {
        throw new Error(
            `Please select Stock classification for ${line}.`
        );
    }

    const entry = findStockRecord(coachNo);

    // Stock record missing: Board operation must continue
    if (!entry) {
        return {
            success: false,
            skipped: true,
            reason: "STOCK RECORD NOT FOUND"
        };
    }

    const [stockId, record] = entry;

    const oldVisit = record.currentVisit || {};

    let oldShop = clean(
        record.currentShop || oldVisit.shop
    );

    // Normalize old spelling
    if (
        upper(oldShop) ===
        "LIFTING BAY:POH:NONLHB"
    ) {
        oldShop = "LIFTING BAY:POH:NON LHB";
    }

    if (upper(oldShop) === upper(newShop)) {
        return {
            success: true,
            skipped: true,
            reason: "SAME SHOP"
        };
    }

    const history = getHistoryList(record.history);

    history.push({
        ...oldVisit,
        shop: oldShop,
        dateOut: movementDate,
        movementType,
        recordedAt: new Date().toISOString()
    });

    const newVisit = {
        ...oldVisit,
        shop: newShop,
        datePlaced: movementDate,
        dateIn: movementDate,
        dateOut: "",
        status: status || oldVisit.status || "",
        remarks: remarks || oldVisit.remarks || ""
    };

    await update(
        ref(database, `${STOCK_PATH}/${stockId}`),
        {
            currentShop: newShop,
            currentVisit: newVisit,
            history,
            updatedAt: new Date().toISOString(),
            updatedBy: "Board Classification Sync"
        }
    );

    return {
        success: true,
        skipped: false,
        shop: newShop
    };
};

/* =========================================================
   START
========================================================= */

async function startIntegration() {

    if (integrationStarted) return;

    integrationStarted = true;

    installStyles();
installSearchCardStyles();
createPanel();
installPositionClick();
    await refreshBoard();

    startStockListener();
    startBoardListener();

    console.log(
        "MR CO-ORDINATION BOARD + COACH STOCK INTEGRATION READY - V5.0"
    );
}

console.log("COACH STOCK INTEGRATION FILE LOADED");

document.addEventListener("DOMContentLoaded", () => {
    console.log("DOM READY");
    console.log(
        "Panel exists:",
        !!document.getElementById("stockBoardPanel")
    );
    console.log(
        "Search input exists:",
        !!document.getElementById("stockBoardSearch")
    );
});

startIntegration();

/* =========================================================
   BOARD MOVE STOCK CLASSIFICATION CHOICE
========================================================= */

window.chooseBoardStockClassification = function(line, coachNo) {

    const key = String(line || "").trim().toUpperCase();

    // Automatic classification lines
    const automatic = getBoardStockClassification(key);

    if (automatic !== null && automatic !== "") {
        return Promise.resolve(automatic);
    }

    let options = [];

    if (SCR_STOCK_LINES.includes(key)) {
        options = [
            "CORROSION:POH:SCR NAC",
            "CORROSION:POH:SCR AC"
        ];
    } else if (N_STOCK_LINES.includes(key)) {
        options = [
            "PAINT:POH:LHB",
            "PAINT:POH:NON LHB"
        ];
    } else {
        // Unmapped line: preserve existing Stock Shop
        return Promise.resolve("");
    }

    return new Promise(resolve => {

        const overlay = document.createElement("div");

        overlay.style.cssText = `
            position:fixed;
            inset:0;
            z-index:1000010;
            background:rgba(0,0,0,.75);
            display:flex;
            align-items:center;
            justify-content:center;
            padding:15px;
        `;

        const box = document.createElement("div");

        box.style.cssText = `
            background:white;
            color:#222;
            width:100%;
            max-width:420px;
            padding:22px;
            border-radius:14px;
            box-sizing:border-box;
        `;

        const heading = document.createElement("h3");
        heading.textContent = "SELECT STOCK CLASSIFICATION";

        const info = document.createElement("p");
        info.textContent =
            "Coach: " + coachNo + " | Destination: " + key;

        const select = document.createElement("select");

        select.style.cssText = `
            width:100%;
            padding:14px;
            font-size:16px;
            margin:12px 0;
            border:1px solid #aaa;
            border-radius:8px;
        `;

        const placeholder = document.createElement("option");
        placeholder.value = "";
        placeholder.textContent = "Select Classification";
        select.appendChild(placeholder);

        options.forEach(value => {
            const option = document.createElement("option");
            option.value = value;
            option.textContent = value;
            select.appendChild(option);
        });

        const buttons = document.createElement("div");

        buttons.style.cssText = `
            display:flex;
            gap:10px;
            margin-top:15px;
        `;

        const cancel = document.createElement("button");
        cancel.type = "button";
        cancel.textContent = "CANCEL";

        cancel.style.cssText = `
            flex:1;
            padding:14px;
            background:#64748b;
            color:white;
            border:0;
            border-radius:8px;
        `;

        const confirm = document.createElement("button");
        confirm.type = "button";
        confirm.textContent = "CONFIRM";

        confirm.style.cssText = `
            flex:1;
            padding:14px;
            background:#16834b;
            color:white;
            border:0;
            border-radius:8px;
        `;

        let finished = false;

        function close(value) {
            if (finished) return;
            finished = true;
            overlay.remove();
            resolve(value);
        }

        cancel.onclick = () => close(null);

        confirm.onclick = () => {
            if (!select.value) {
                alert("Please select a classification.");
                return;
            }

            close(select.value);
        };

        overlay.addEventListener("click", event => {
            if (event.target === overlay) {
                close(null);
            }
        });

        buttons.append(cancel, confirm);
        box.append(heading, info, select, buttons);
        overlay.appendChild(box);
        document.body.appendChild(overlay);
    });
};

/* =========================================================
   PULL OUT DESTINATION → COACH STOCK
   VERSION 1.0
========================================================= */

const PULL_OUT_DESTINATIONS = [
    "AW CORROSION:POH:LHB",
    "AW CORROSION:POH:NON LHB",
    "BAHAR LINE:POH:NON LHB",
    "CORROSION:POH:L SHOP",
    "LHB:POH:BAHAR LINE",
    "LIFTING BAY:POH:LHB",
    "POH:NOMINATION:CONV:RCC/NMG",
    "POWER CAR:POH",
    "POH:NOMINATION FOR MLR",
    "WIP:MLR:LHB",
     "YARD:POH:LHB",
     "YARD:POH:NON LHB"
    
];

window.getPullOutDestinations = function () {
    return [...PULL_OUT_DESTINATIONS];
};

/*
 Prepare Stock update without writing separately.
 Board and Stock will be saved together.
*/

window.prepareCoachStockPullOut = function ({
    coachNo,
    newShop,
    movementDate
}) {
    const entry = findStockRecord(coachNo);

    if (!entry) {
        throw new Error(
            "Coach Stock record not found: " + coachNo
        );
    }

    const [stockId, record] = entry;
    const oldVisit = record.currentVisit || {};
    const history = getHistoryList(record.history);

    history.push({
        ...oldVisit,
        shop: record.currentShop || oldVisit.shop || "",
        dateOut: movementDate,
        movementType: "PULLED OUT FROM BOARD",
        recordedAt: new Date().toISOString()
    });

    const newVisit = {
        ...oldVisit,
        shop: newShop,
        datePlaced: movementDate,
        dateIn: movementDate,
        dateOut: "",
        status: "POH",
        remarks: "Pulled Out from MR Coordination Board"
    };

    const base = `${STOCK_PATH}/${stockId}`;

    return {
        [`${base}/currentShop`]: newShop,
        [`${base}/currentVisit`]: newVisit,
        [`${base}/history`]: history,
        [`${base}/updatedAt`]: new Date().toISOString(),
        [`${base}/updatedBy`]: "Board Pull Out"
    };
};



