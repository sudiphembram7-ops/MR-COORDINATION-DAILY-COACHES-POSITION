/* =========================================================
   MR CO-ORDINATION BOARD
   BOARD.JS
   VERSION 15.6 FINAL
   ---------------------------------------------------------
   MATCHED WITH:
   ---------------------------------------------------------
   board.html
   firebase-config.js V12
   firebase-board.js V12
   ---------------------------------------------------------
   VERSION 15.6 FEATURES
   ✔ CELL CLICK → COACH NO AUTO FOCUS
   ✔ ENTER → COACH TYPE
   ✔ ENTER → STATUS
   ✔ STATUS OPTIONAL
   ✔ STATUS ENTER → SAVE
   ✔ STATUS BLANK SAVE SUPPORTED
   ✔ SAVE BUTTON FORM SUBMIT FIX
   ✔ SAVE EVENT PREVENT DEFAULT
   ✔ FIREBASE SAVE ERROR HANDLING
   ✔ FIREBASE SAVE SIGNATURE COMPATIBILITY
   ✔ UPDATE BUTTON FIX
   ✔ DELETE BUTTON FIX
   ✔ PULL OUT BUTTON FIX
   ✔ RETURN BUTTON FIX
   ✔ PRINT BUTTON FIX
   ✔ SAFARI / MOBILE FIX
   ✔ MODAL STATE FIX
   ✔ PULLED OUT DELETE FIX
   ✔ RETURN TO ANY EMPTY CELL
   ✔ REALTIME BOARD
   ✔ SEARCH
   ✔ DRAG & DROP
   ✔ MOBILE LONG PRESS
   ✔ COUNTERS
   ✔ DUPLICATE PROTECTION
   ✔ HISTORY
   ✔ AUDIT LOG
   ✔ EXCEL / CSV
   ✔ PDF / PRINT
   ✔ FULL SCREEN
   ✔ DATABASE STATUS
   ✔ TOTAL CAPACITY 145
========================================================= */


/* =========================================================
   FIREBASE IMPORT
========================================================= */

import {
    database,
    auth
} from "./firebase-config.js";

import {
    ref,
    get,
    update,
    push,
    onValue
} from "https://www.gstatic.com/firebasejs/11.0.2/firebase-database.js";

import {
    onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/11.0.2/firebase-auth.js";

import {
    firebaseSaveCoach,
    firebaseUpdateCoach,
    firebaseDeleteCoach,
    updateCoachPosition,
    getShopFromLine
} from "./firebase-board.js";


/* =========================================================
   VERSION
========================================================= */

const BOARD_VERSION = "15.6 FINAL";


/* =========================================================
   DATABASE PATHS
========================================================= */

const BOARD_PATH = "coachBoard";

const PULLED_OUT_PATH = "pulledOut";

const HISTORY_PATH = "history";

const AUDIT_PATH = "auditLog";


/* =========================================================
   TOTAL BOARD CAPACITY
========================================================= */

const TOTAL_CAPACITY = 145;


/* =========================================================
   GLOBAL STATE
========================================================= */

let boardData = {};

let pulledOutData = {};

let adminLoggedIn = false;

let modalInstance = null;

let selectedLine = "";

let selectedPosition = "";

let editingMode = false;
let searchViewMode = false;

let returnMode = false;

let selectedPulledOutKey = "";

let selectedPulledOutCoach = null;

let dragSource = null;
let clickMoveSource = null;
let longPressTimer = null;

let isLongPress = false;
let mobileDragHandler = null;
let mobileDragTimeout = null;


/* =========================================================
   DOM READY
========================================================= */

document.addEventListener(
    "DOMContentLoaded",
    () => {

        console.log(
            "========================================"
        );

        console.log(
            `MR CO-ORDINATION BOARD V${BOARD_VERSION}`
        );

        console.log(
            "BOARD.JS LOADED"
        );

        console.log(
            "========================================"
        );

        initializeBoard();

    }
);


/* =========================================================
   INITIALIZE BOARD
========================================================= */

function initializeBoard() {

    initializeModal();
    initializeCoachTypeSearch();

    initializeButtons();

    initializeSearch();

    initializePulledOutSearch();

    initializeBoardCells();

    initializeDragDrop();

    initializeAuth();

    startClock();

    listenBoard();

    listenPulledOut();

    listenDatabaseStatus();

    updateCounters();

    console.log(
        "BOARD INITIALIZATION COMPLETE"
    );

}


/* =========================================================
   AUTH
========================================================= */

function initializeAuth() {

    onAuthStateChanged(
        auth,
        user => {

            adminLoggedIn = !!user;

            console.log(
                "AUTH:",
                adminLoggedIn
                    ? "ADMIN LOGGED IN"
                    : "NOT LOGGED IN"
            );

            updateEditButtons();

        }
    );

}


/* =========================================================
   ADMIN CHECK
========================================================= */

function requireAdmin() {

    if (!adminLoggedIn) {

        showMessage(
            "Please login from Admin page first.",
            "warning"
        );

        return false;
    }

    return true;

}



/* =========================================================
   MODAL INITIALIZE - FIXED
========================================================= */

function initializeModal() {

    const modalElement =
        document.getElementById("coachModal");

    if (!modalElement) {
        console.warn("coachModal not found.");
        return;
    }

    // Bootstrap Modal
    if (window.bootstrap) {

        modalInstance =
            bootstrap.Modal.getOrCreateInstance(
                modalElement
            );

    }

    // Close button handling
    const closeButtons =
        modalElement.querySelectorAll(
            '[data-bs-dismiss="modal"]'
        );

    closeButtons.forEach(button => {

        button.addEventListener("click", event => {

            if (!returnMode) {
                resetModal();
            }

        });

    });

    // Modal completely closed
    modalElement.addEventListener(
        "hidden.bs.modal",
        () => {

            if (!returnMode) {
                resetModal();
            }

        }
    );


/* =========================================================
   COACH NUMBER AUTOCOMPLETE FROM STOCK
========================================================= */

const stockCoachInput = document.getElementById("modalCoachNo");

if (
    stockCoachInput &&
    !stockCoachInput.dataset.stockAutocompleteReady
) {
    stockCoachInput.dataset.stockAutocompleteReady = "true";

    let stockMatchesBox = document.createElement("div");
    stockMatchesBox.id = "stockCoachSuggestions";

    stockMatchesBox.style.cssText = `
        display:none;
        width:100%;
        max-height:260px;
        overflow-y:auto;
        background:white;
        border:2px solid #2675d8;
        border-radius:10px;
        margin-top:5px;
        box-shadow:0 5px 15px rgba(0,0,0,.18);
        position:relative;
        z-index:1000050;
    `;

    stockCoachInput.insertAdjacentElement(
        "afterend",
        stockMatchesBox
    );

    function fillSelectedStockCoach(item) {

        const fields = getModalElements();

        // FULL COACH NUMBER
        if (fields.coachNo) {
            fields.coachNo.value = item.coachNo;
        }

        // COACH CODE / TYPE
        const code = item.coachCode || item.coachType || "";

        if (fields.coachType && code) {

            if (
                fields.coachType.tagName === "SELECT" &&
                !Array.from(fields.coachType.options).some(
                    option => option.value === code
                )
            ) {
                fields.coachType.add(new Option(code, code));
            }

            fields.coachType.value = code;

            fields.coachType.dispatchEvent(
                new Event("change", { bubbles: true })
            );
        }

        // STATUS
        if (fields.status) {

            const status = item.status || "";

            if (
                fields.status.tagName === "SELECT" &&
                status &&
                !Array.from(fields.status.options).some(
                    option => option.value === status
                )
            ) {
                fields.status.add(new Option(status, status));
            }

            fields.status.value = status;

            fields.status.dispatchEvent(
                new Event("change", { bubbles: true })
            );
        }

        // STOCK CLASSIFICATION
        const stockSelect =
            document.getElementById("stockShopChoice");

        if (stockSelect && item.classification) {

            const matchingOption = Array.from(
                stockSelect.options
            ).find(option =>
                option.value.trim().toUpperCase() ===
                item.classification.trim().toUpperCase()
            );

            if (matchingOption) {
                stockSelect.value = matchingOption.value;

                stockSelect.dispatchEvent(
                    new Event("change", { bubbles: true })
                );
            }
        }

        stockMatchesBox.style.display = "none";
        stockMatchesBox.innerHTML = "";

        console.log("SELECTED STOCK COACH:", item);
    }

    stockCoachInput.addEventListener("input", () => {

        if (editingMode || returnMode || selectedPulledOutCoach) {
            stockMatchesBox.style.display = "none";
            return;
        }

        const query = stockCoachInput.value.trim();

        stockMatchesBox.innerHTML = "";

        if (query.length < 3) {
            stockMatchesBox.style.display = "none";
            return;
        }

        if (typeof window.getStockCoachMatches !== "function") {
            console.warn("Stock search function not available.");
            return;
        }

        const matches = window.getStockCoachMatches(query);

        if (!matches.length) {
            stockMatchesBox.innerHTML =
                '<div style="padding:13px;color:#b45309">No matching Coach found in Stock.</div>';

            stockMatchesBox.style.display = "block";
            return;
        }

        matches.forEach(item => {

            const button = document.createElement("button");

            button.type = "button";

            button.style.cssText = `
                display:block;
                width:100%;
                padding:13px;
                text-align:left;
                background:white;
                border:0;
                border-bottom:1px solid #ddd;
                color:#26364b;
                font-size:15px;
                cursor:pointer;
            `;

            const number = document.createElement("strong");
            number.textContent = item.coachNo;

            const details = document.createElement("div");
            details.style.cssText =
                "font-size:13px;color:#555;margin-top:5px";

            details.textContent =
                "Code: " + (item.coachCode || "-") +
                " | Status: " + (item.status || "-");

            button.append(number, details);

            button.addEventListener("mousedown", event => {
                event.preventDefault();
            });

            button.addEventListener("click", () => {
                fillSelectedStockCoach(item);
            });

            stockMatchesBox.appendChild(button);
        });

        stockMatchesBox.style.display = "block";
    });

    stockCoachInput.addEventListener("blur", () => {
        setTimeout(() => {
            stockMatchesBox.style.display = "none";
        }, 250);
    });
}
}



/* =========================================================
   MODAL ELEMENTS
========================================================= */

function getModalElements() {

    return {

        shop:
            document.getElementById(
                "modalShop"
            ),

        line:
            document.getElementById(
                "modalLine"
            ),

        position:
            document.getElementById(
                "modalPosition"
            ),

        coachNo:
            document.getElementById(
                "modalCoachNo"
            ),

        coachType:
            document.getElementById(
                "modalCoachType"
            ),

        status:
            document.getElementById(
                "modalStatus"
            ),

        save:
            document.getElementById(
                "saveCoachBtn"
            ),

        update:
            document.getElementById(
                "updateCoachBtn"
            ),

        pullOut:
            document.getElementById(
                "pullOutBtn"
            ),

        return:
            document.getElementById(
                "returnToBoardBtn"
            ),

        delete:
            document.getElementById(
                "deleteCoachBtn"
            )

    };

}


/* =========================================================
   RESET MODAL
========================================================= */

function resetModal() {

    if (returnMode) {
        return;
    }

    selectedLine = "";

    selectedPosition = "";

    editingMode = false;

searchViewMode = false;

returnMode = false;

    selectedPulledOutKey = "";

    selectedPulledOutCoach = null;

    const el =
        getModalElements();

    if (el.shop)
        el.shop.value = "";

    if (el.line)
        el.line.value = "";

    if (el.position)
        el.position.value = "";

    if (el.coachNo)
        el.coachNo.value = "";

    if (el.coachType)
        el.coachType.value = "";

    if (el.status)
        el.status.value = "";
        [
    el.shop,
    el.line,
    el.position,
    el.coachNo,
    el.coachType,
    el.status
].forEach(field => {
    if (field) {
        field.disabled = false;
    }
});

    updateEditButtons();

}


/* =========================================================
   UPDATE BUTTON VISIBILITY
========================================================= */

function updateEditButtons() {

    const el =
        getModalElements();

    if (!el.save)
        return;
/* =====================================================
   SEARCH DETAILS - VIEW ONLY MODE
===================================================== */

if (searchViewMode) {

    el.save.style.display = "none";

    if (el.update)
        el.update.style.display = "none";

    if (el.pullOut)
        el.pullOut.style.display = "none";

    if (el.return)
        el.return.style.display = "none";

    if (el.delete)
        el.delete.style.display = "none";

    return;
}

    /* =====================================================
       RETURN MODE
    ===================================================== */

    if (
        returnMode &&
        selectedPulledOutCoach
    ) {

        el.save.style.display = "none";

        if (el.update)
            el.update.style.display = "none";

        if (el.pullOut)
            el.pullOut.style.display = "none";

        if (el.return)
            el.return.style.display =
                adminLoggedIn ? "" : "none";

        if (el.delete)
            el.delete.style.display =
                adminLoggedIn ? "" : "none";

        return;
    }


    /* =====================================================
       NEW COACH
    ===================================================== */

    if (
        !editingMode &&
        !selectedPulledOutCoach
    ) {

        el.save.style.display =
            adminLoggedIn ? "" : "none";

        if (el.update)
            el.update.style.display = "none";

        if (el.pullOut)
            el.pullOut.style.display = "none";

        if (el.return)
            el.return.style.display = "none";

        if (el.delete)
            el.delete.style.display = "none";

        return;
    }


    /* =====================================================
       EXISTING COACH
    ===================================================== */

    if (
        editingMode &&
        !selectedPulledOutCoach
    ) {

        el.save.style.display = "none";

        if (el.update)
            el.update.style.display =
                adminLoggedIn ? "" : "none";

        if (el.pullOut)
            el.pullOut.style.display =
                adminLoggedIn ? "" : "none";

        if (el.return)
            el.return.style.display = "none";

        if (el.delete)
            el.delete.style.display =
                adminLoggedIn ? "" : "none";

        return;
    }


    /* =====================================================
       PULLED OUT COACH
    ===================================================== */

    if (selectedPulledOutCoach) {

        el.save.style.display = "none";

        if (el.update)
            el.update.style.display = "none";

        if (el.pullOut)
            el.pullOut.style.display = "none";

        if (el.return)
            el.return.style.display =
                adminLoggedIn ? "" : "none";

        if (el.delete)
            el.delete.style.display =
                adminLoggedIn ? "" : "none";

    }

}


/* =========================================================
   OPEN NEW COACH MODAL
========================================================= */

function openNewCoachModal(
    line,
    position
) {

    if (!requireAdmin())
        return;

    resetModal();

    selectedLine = clean(line);

    selectedPosition = clean(position);

    const el =
        getModalElements();

    if (el.shop)
        el.shop.value =
            getShopFromLine(
                selectedLine
            );

    if (el.line)
        el.line.value =
            selectedLine;

    if (el.position)
        el.position.value =
            selectedPosition;

    editingMode = false;

    returnMode = false;

    selectedPulledOutKey = "";

    selectedPulledOutCoach = null;

    updateEditButtons();

    showModal();

}


/* =========================================================
   STOCK COACH → EXISTING BOARD ENTRY MODAL
   NO FIREBASE WRITE BEFORE SAVE
========================================================= */







window.openStockCoachEntryModal = function (data) {

    if (!data || !requireAdmin()) return;

    const line = clean(data.line);
    const position = clean(data.position);
    const coachNo = clean(data.coachNo);
    const coachType = clean(data.coachType);
    const status = clean(data.status);

    
if (!line || !position) {
    showMessage(
        "Line and Position are required.",
        "warning"
    );
    return;
}


    resetModal();

    selectedLine = line;
    selectedPosition = position;

    editingMode = false;
    searchViewMode = false;
    returnMode = false;

    selectedPulledOutKey = "";
    selectedPulledOutCoach = null;

    const el = getModalElements();

    if (el.shop) el.shop.value = getShopFromLine(line);
    if (el.line) el.line.value = line;
    if (el.position) el.position.value = position;

    // STOCK CLASSIFICATION DROPDOWN
    const stockWrap = document.getElementById("stockShopChoiceWrap");
    const stockSelect = document.getElementById("stockShopChoice");

    const upperLine = line.toUpperCase();

    const scrLines = [
        "SCR21", "SCR22", "SCR15", "SCR16",
        "SCR18", "SCR19", "SCR13", "SCR14",
        "SCR11", "SCR12", "F11", "J6"
    ];

    const nLines = ["N2", "N3", "N5", "N7", "N8"];

    if (stockWrap && stockSelect) {

        stockWrap.style.setProperty("display", "none", "important");

        stockSelect.innerHTML =
            '<option value="">Select Stock Shop</option>';

        stockSelect.value = "";

        if (scrLines.includes(upperLine)) {
            stockSelect.innerHTML = `
                <option value="">Select Stock Shop</option>
                <option value="CORROSION:POH:SCR NAC">CORROSION:POH:SCR NAC</option>
                <option value="CORROSION:POH:SCR AC">CORROSION:POH:SCR AC</option>
            `;
            stockWrap.style.setProperty("display", "block", "important");
        }

        else if (nLines.includes(upperLine)) {
            stockSelect.innerHTML = `
                <option value="">Select Stock Shop</option>
                <option value="PAINT:POH:LHB">PAINT:POH:LHB</option>
                <option value="PAINT:POH:NON LHB">PAINT:POH:NON LHB</option>
            `;
            stockWrap.style.setProperty("display", "block", "important");
        }
    }

    console.log("STOCK DROPDOWN CHECK:", {
        line: upperLine,
        visible: stockWrap ? getComputedStyle(stockWrap).display : "NOT FOUND",
        options: stockSelect?.options.length
    });

    // FILL STOCK COACH DETAILS
    const modalElement = document.getElementById("coachModal");

    let filled = false;

    const fillStockData = () => {

        if (filled) return;
        filled = true;

        const fields = getModalElements();

        if (fields.coachNo) {
            fields.coachNo.value = coachNo;
            fields.coachNo.dispatchEvent(new Event("input", { bubbles: true }));
            fields.coachNo.dispatchEvent(new Event("change", { bubbles: true }));
        }

        if (fields.coachType && coachType) {

            if (
                fields.coachType.tagName === "SELECT" &&
                !Array.from(fields.coachType.options).some(
                    option => option.value === coachType
                )
            ) {
                fields.coachType.add(new Option(coachType, coachType));
            }

            fields.coachType.value = coachType;
            fields.coachType.dispatchEvent(new Event("change", { bubbles: true }));
        }

        if (fields.status && status) {

            if (
                fields.status.tagName === "SELECT" &&
                !Array.from(fields.status.options).some(
                    option => option.value === status
                )
            ) {
                fields.status.add(new Option(status, status));
            }

            fields.status.value = status;
            fields.status.dispatchEvent(new Event("change", { bubbles: true }));
        }

        console.log("STOCK DATA FILLED:", {
            coachNo, coachType, status, line, position
        });
    };

    if (modalElement) {
        modalElement.addEventListener(
            "shown.bs.modal",
            fillStockData,
            { once: true }
        );
    }

    updateEditButtons();
    showModal();

    setTimeout(() => {
        if (!filled) fillStockData();
    }, 300);
};


/* =========================================================
   OPEN EXISTING COACH MODAL
========================================================= */

function openCoachModal(
    line,
    position,
    coach
) {

    if (!coach)
        return;

    if (!requireAdmin())
        return;

    if (returnMode) {

        handleReturnCellClick(
            document.getElementById(
                makeCellId(
                    line,
                    position
                )
            ),
            line,
            position
        );

        return;
    }

    resetModal();

    selectedLine = clean(line);

    selectedPosition = clean(position);

    editingMode = true;

    const el =
        getModalElements();

    if (el.shop)
        el.shop.value =
            getShopFromLine(
                selectedLine
            );

    if (el.line)
        el.line.value =
            selectedLine;

    if (el.position)
        el.position.value =
            selectedPosition;

    if (el.coachNo)
        el.coachNo.value =
            clean(
                coach.coachNo
            );

    if (el.coachType)
        el.coachType.value =
            clean(
                coach.coachType
            );

    if (el.status)
        el.status.value =
            clean(
                coach.status
            );

    updateEditButtons();

    showModal();

}
/* =========================================================
   OPEN SEARCH COACH DETAILS
   SEARCH RESULT → VIEW ONLY POPUP
========================================================= */


function openSearchCoachDetails(line, position, coach) {

    if (!coach) return;

    document.getElementById("normalCoachDetailsView")?.remove();

    const shop = coach.shop || getShopFromLine(line) || "N/A";
    const coachNo = coach.coachNo || "N/A";
    const coachType = coach.coachType || "N/A";
    const status = coach.status || "N/A";
    const location = [line, position].filter(Boolean).join(" / ");

    const overlay = document.createElement("div");
    overlay.id = "normalCoachDetailsView";

    overlay.style.cssText = `
        position:fixed;
        inset:0;
        z-index:100001;
        background:rgba(0,0,0,.65);
        display:flex;
        align-items:center;
        justify-content:center;
        padding:16px;
        overflow-y:auto;
    `;

    const card = document.createElement("div");

    card.style.cssText = `
        width:100%;
        max-width:520px;
        background:#f7faff;
        border:2px solid #c9ddff;
        border-radius:24px;
        overflow:hidden;
        box-shadow:0 10px 35px rgba(0,0,0,.25);
    `;

    const header = document.createElement("div");

    header.style.cssText = `
        padding:22px 18px;
        color:white;
        background:linear-gradient(120deg,#1684ff,#0047d9);
        font-size:25px;
        font-weight:800;
        text-align:center;
    `;

    header.textContent = "🚆 COACH DETAILS";

    const body = document.createElement("div");
    body.style.cssText = "padding:18px;";

    const numberSection = document.createElement("div");

    numberSection.style.cssText = `
        display:flex;
        align-items:center;
        gap:15px;
        margin-bottom:22px;
        padding:12px 5px;
    `;

    const icon = document.createElement("div");

    icon.style.cssText = `
        width:75px;
        height:75px;
        border-radius:50%;
        background:#e5efff;
        display:flex;
        align-items:center;
        justify-content:center;
        font-size:42px;
        flex-shrink:0;
    `;

    icon.textContent = "🚆";

    const numberInfo = document.createElement("div");

    const numberLabel = document.createElement("div");
    numberLabel.textContent = "COACH NUMBER";
    numberLabel.style.cssText =
        "font-size:15px;color:#666;";

    const numberValue = document.createElement("div");
    numberValue.textContent = coachNo;
    numberValue.style.cssText = `
        font-size:clamp(25px,7vw,36px);
        font-weight:800;
        color:#2870e8;
        overflow-wrap:anywhere;
    `;

    numberInfo.append(numberLabel, numberValue);
    numberSection.append(icon, numberInfo);

    const details = document.createElement("div");

    details.style.cssText = `
        display:grid;
        grid-template-columns:repeat(3,minmax(0,1fr));
        background:#edf4ff;
        border-radius:18px;
        padding:15px 5px;
        margin-bottom:16px;
    `;

    function addDetail(label, value, border) {

        const item = document.createElement("div");

        item.style.cssText = `
            min-width:0;
            padding:5px 10px;
            ${border ? "border-right:3px solid #d6e0ef;" : ""}
        `;

        const heading = document.createElement("div");
        heading.textContent = label;
        heading.style.cssText =
            "font-size:12px;color:#64748b;margin-bottom:10px;";

        const content = document.createElement("div");
        content.textContent = value;
        content.style.cssText = `
            font-size:clamp(12px,3.5vw,17px);
            font-weight:800;
            color:#253449;
            overflow-wrap:anywhere;
        `;

        item.append(heading, content);
        details.appendChild(item);
    }

    addDetail("SHOP", shop, true);
    addDetail("LINE/POSITION", location || "N/A", true);
    addDetail("COACH TYPE", coachType, false);

    const statusBox = document.createElement("div");

    statusBox.style.cssText = `
        display:flex;
        justify-content:space-between;
        align-items:center;
        gap:10px;
        background:#dcf8e8;
        border-radius:18px;
        padding:18px;
        margin-top:16px;
    `;

    const statusLabel = document.createElement("strong");
    statusLabel.textContent = "STATUS";
    statusLabel.style.cssText =
        "font-size:20px;color:#39835b;";

    const statusValue = document.createElement("span");
    statusValue.textContent = status;
    statusValue.style.cssText = `
        background:#39835b;
        color:white;
        padding:12px 20px;
        border-radius:14px;
        font-weight:800;
        overflow-wrap:anywhere;
    `;

    statusBox.append(statusLabel, statusValue);

    const footer = document.createElement("div");

    footer.style.cssText = `
        padding:15px 18px;
        background:#f1f4f8;
        border-top:1px solid #ddd;
    `;

    const closeButton = document.createElement("button");

    closeButton.type = "button";
    closeButton.textContent = "CLOSE";

    closeButton.style.cssText = `
        width:100%;
        padding:16px;
        border:0;
        border-radius:12px;
        background:#3970aa;
        color:white;
        font-size:18px;
        font-weight:800;
    `;

    closeButton.onclick = () => overlay.remove();

    overlay.addEventListener("click", event => {
        if (event.target === overlay) overlay.remove();
    });

    footer.appendChild(closeButton);

    body.append(numberSection, details, statusBox);
    card.append(header, body, footer);
    overlay.appendChild(card);

    document.body.appendChild(overlay);
}


/* =========================================================
   SHOW MODAL
   ---------------------------------------------------------
   V15.6:
   NEW COACH → AUTOMATIC COACH NO FOCUS
   EDIT/PULLED OUT → NO AUTO FOCUS
========================================================= */

function showModal() {

    const modalElement =
        document.getElementById(
            "coachModal"
        );

    if (!modalElement)
        return;


    if (window.bootstrap) {

        modalInstance =
            bootstrap.Modal.getOrCreateInstance(
                modalElement
            );


        /*
           Modal fully visible হওয়ার পরে
           Coach No focus করা হবে।
        */

        modalElement.addEventListener(
            "shown.bs.modal",
            () => {

                autoFocusCoachEntry();

            },
            {
                once: true
            }
        );


        modalInstance.show();

    }
    else {

        /*
           Bootstrap unavailable fallback.
        */

        modalElement.style.display = "block";

        modalElement.classList.add("show");

        modalElement.removeAttribute(
            "aria-hidden"
        );


        setTimeout(
            () => {

                autoFocusCoachEntry();

            },
            150
        );

    }

}


/* =========================================================
   AUTO FOCUS COACH NUMBER
========================================================= */

function autoFocusCoachEntry() {

    /*
       Edit mode হলে automatic focus নয়।
    */

    if (editingMode)
        return;


    /*
       Return mode হলে automatic focus নয়।
    */

    if (returnMode)
        return;


    /*
       Pulled-out coach হলে automatic focus নয়।
    */

    if (selectedPulledOutCoach)
        return;


    const coachNo =
        document.getElementById(
            "modalCoachNo"
        );


    if (!coachNo)
        return;


    setTimeout(
        () => {

            try {

                coachNo.focus();


                /*
                   Existing value থাকলে select করবে।
                */

                if (
                    typeof coachNo.select ===
                    "function" &&
                    coachNo.value
                ) {

                    coachNo.select();

                }

            }
            catch (error) {

                console.warn(
                    "Coach No focus failed:",
                    error
                );

            }

        },
        100
    );

}


/* =========================================================
   CLOSE MODAL
========================================================= */

function closeModal() {

    const modalElement =
        document.getElementById(
            "coachModal"
        );

    if (modalInstance) {

        modalInstance.hide();

        return;

    }

    if (modalElement) {

        modalElement.classList.remove(
            "show"
        );

        modalElement.style.display =
            "none";

    }

}


/* =========================================================
   BUTTON INITIALIZATION
========================================================= */

function initializeButtons() {

    const el =
        getModalElements();


    /* =====================================================
       SAVE
    ===================================================== */

    if (el.save) {

        el.save.addEventListener(
            "click",
            event => {

                event.preventDefault();

                event.stopPropagation();

                saveCoach(event);

            }
        );

    }


    /* =====================================================
       UPDATE
    ===================================================== */

    if (el.update) {

        el.update.addEventListener(
            "click",
            event => {

                event.preventDefault();

                event.stopPropagation();

                updateCoach(event);

            }
        );

    }


    /* =====================================================
       DELETE
    ===================================================== */

    if (el.delete) {

        el.delete.addEventListener(
            "click",
            event => {

                event.preventDefault();

                event.stopPropagation();

                deleteCoach(event);

            }
        );

    }


    /* =====================================================
       PULL OUT
    ===================================================== */

    if (el.pullOut) {

        el.pullOut.addEventListener(
            "click",
            event => {

                event.preventDefault();

                event.stopPropagation();

                pullOutCoach(event);

            }
        );

    }


    /* =====================================================
       RETURN
    ===================================================== */

    if (el.return) {

        el.return.addEventListener(
            "click",
            event => {

                event.preventDefault();

                event.stopPropagation();

                returnPulledOutCoach(event);

            }
        );

    }


    /* =====================================================
       REFRESH
    ===================================================== */

    const refresh =
        document.getElementById(
            "refreshBtn"
        );

    if (refresh) {

        refresh.addEventListener(
            "click",
            event => {

                event.preventDefault();

                loadBoardOnce();

                loadPulledOutOnce();

            }
        );

    }


    /* =====================================================
       FULL SCREEN
    ===================================================== */

    const fullscreen =
        document.getElementById(
            "fullscreenBtn"
        );

    if (fullscreen) {

        fullscreen.addEventListener(
            "click",
            event => {

                event.preventDefault();

                toggleFullscreen();

            }
        );

    }


    /* =====================================================
       EXCEL
    ===================================================== */

    const excel =
        document.getElementById(
            "excelBtn"
        );

    if (excel) {

        excel.addEventListener(
            "click",
            event => {

                event.preventDefault();

                exportExcel();

            }
        );

    }


    /* =====================================================
       PDF / PRINT
    ===================================================== */

    const pdf =
        document.getElementById(
            "pdfBtn"
        );

    if (pdf) {

        pdf.addEventListener(
            "click",
            event => {

                event.preventDefault();

                openPrintPage();

            }
        );

    }


    const printBtn =
        document.getElementById(
            "printBtn"
        );

    if (printBtn) {

        printBtn.addEventListener(
            "click",
            event => {

                event.preventDefault();

                openPrintPage();

            }
        );

    }


    /*
       V15.6
       Coach entry keyboard navigation.
    */

    initializeCoachEntryKeyboard();

}


/* =========================================================
   COACH ENTRY KEYBOARD NAVIGATION
   ---------------------------------------------------------
   NEW COACH:

   Coach No
       ↓ Enter
   Coach Type
       ↓ Enter
   Status
       ↓ Enter
   SAVE

   STATUS IS OPTIONAL.
========================================================= */


function initializeCoachEntryKeyboard() {

    const coachNo =
        document.getElementById("modalCoachNo");

    const coachTypeSearch =
        document.getElementById("coachTypeSearch");

    const coachType =
        document.getElementById("modalCoachType");

    const status =
        document.getElementById("modalStatus");

    if (!coachNo || !coachTypeSearch || !coachType || !status) {
        console.warn("Coach keyboard fields missing.");
        return;
    }

    coachNo.addEventListener("keydown", event => {

        if (event.key !== "Enter") return;

        event.preventDefault();

        if (editingMode || returnMode || selectedPulledOutCoach)
            return;

        coachTypeSearch.focus();

    });

    coachTypeSearch.addEventListener("keydown", event => {

        if (event.key !== "Enter") return;

        event.preventDefault();

        if (editingMode || returnMode || selectedPulledOutCoach)
            return;

        const typed = coachTypeSearch.value.trim().toUpperCase();

        const exact = Array.from(coachType.options).find(
            option => option.value.toUpperCase() === typed
        );

        if (exact) {
            coachType.value = exact.value;
        }

        if (!coachType.value) {
            coachTypeSearch.dispatchEvent(
                new Event("input", { bubbles: true })
            );
            return;
        }

        status.focus();

    });

    status.addEventListener("keydown", event => {

        if (event.key !== "Enter") return;

        event.preventDefault();

        if (editingMode || returnMode || selectedPulledOutCoach)
            return;

        saveCoach(event);

    });

}

    


/* =========================================================
   NORMALIZE COACH STATUS
   ---------------------------------------------------------
   Blank / Select / -- → blank
========================================================= */

function normalizeCoachStatus(
    value
) {

    const status =
        clean(
            value
        );


    if (
        !status ||
        status === "Select" ||
        status === "--"
    ) {

        return "";

    }


    return status.toUpperCase();

}


/* =========================================================
   SAVE COACH
   V15.6 FINAL
========================================================= */

async function saveCoach(event) {

    if (event) {

        event.preventDefault();

        event.stopPropagation();

    }


    console.log(
        "SAVE BUTTON / ENTER SAVE"
    );


    if (!requireAdmin()) {

        console.warn(
            "SAVE BLOCKED: USER NOT AUTHENTICATED"
        );

        return;

    }


    const el =
        getModalElements();


    if (!el.line) {

        showMessage(
            "Line field not found. Check board.html.",
            "danger"
        );

        console.error(
            "modalLine element missing"
        );

        return;

    }


    if (!el.position) {

        showMessage(
            "Position field not found. Check board.html.",
            "danger"
        );

        console.error(
            "modalPosition element missing"
        );

        return;

    }


    if (!el.coachNo) {

        showMessage(
            "Coach Number field not found.",
            "danger"
        );

        return;

    }


    if (!el.coachType) {

        showMessage(
            "Coach Type field not found.",
            "danger"
        );

        return;

    }


    const line =
        clean(
            el.line.value
        );


    const position =
        clean(
            el.position.value
        );


    const coachNo =
        clean(
            el.coachNo.value
        );


    const coachType =
        clean(
            el.coachType.value
        );


    /*
       V15.6
       Status optional.
       Blank থাকলে blank save হবে।
    */

    const status =
        normalizeCoachStatus(
            el.status?.value
        );


    const shop =
        getShopFromLine(
            line
        );


    /* =====================================================
       VALIDATION
    ===================================================== */

    if (!line) {

        showMessage(
            "Line is required.",
            "warning"
        );

        el.line.focus();

        return;

    }


    if (!position) {

        showMessage(
            "Position is required.",
            "warning"
        );

        el.position.focus();

        return;

    }


    if (!coachNo) {

        showMessage(
            "Coach Number is required.",
            "warning"
        );

        el.coachNo.focus();

        return;

    }


    if (!coachType) {

        showMessage(
            "Coach Type is required.",
            "warning"
        );

        el.coachType.focus();

        return;

    }


    /* =====================================================
       CHECK LOCAL BOARD DUPLICATE
    ===================================================== */

    const existingAtPosition =
        boardData?.[
            line
        ]?.[
            position
        ];


    if (existingAtPosition) {

        showMessage(
            `${line} / ${position} is already occupied by Coach ${existingAtPosition.coachNo || ""}.`,
            "warning"
        );

        return;

    }


    /* =====================================================
       CHECK DUPLICATE COACH NUMBER
    ===================================================== */

    const duplicate =
        findCoachByNumber(
            coachNo
        );


    if (duplicate) {

        showMessage(
            `Coach ${coachNo} already exists at ${duplicate.line} / ${duplicate.position}.`,
            "warning"
        );

        return;

    }
const stockChoice =
    document.getElementById("stockShopChoice")?.value || "";

const stockClassification =
    window.getBoardStockClassification?.(
        line,
        stockChoice
    );

if (stockClassification === "") {
    showMessage(
        `Please select Coach Stock classification for ${line}.`,
        "warning"
    );

    document.getElementById("stockShopChoice")?.focus();
    return;
}

    const coach = {

        shop:
            shop,

        line:
            line,

        position:
            position,

        coachNo:
            coachNo,

        coachType:
            coachType,

        status:
            status,

        updatedAt:
            new Date().toISOString()

    };


    console.log(
        "SAVE DATA:",
        coach
    );


    try {

        await callFirebaseSaveCoach(
            coach
        );
let stockSyncWarning = "";

try {
    const syncResult =
        await window.syncCoachStockFromBoard({
            coachNo,
            line,
            classification: stockChoice,
            status
        });

    if (syncResult?.skipped &&
        syncResult.reason === "STOCK RECORD NOT FOUND") {
        stockSyncWarning =
            " Board saved; matching Coach Stock record was not found.";
    }

} catch (stockError) {
    console.error("Stock Classification Sync Error:", stockError);

    stockSyncWarning =
        " Board saved, but Coach Stock update failed: " +
        stockError.message;
}

        await writeLocalHistory(
            "ADD_COACH",
            coach
        );


        if (stockSyncWarning) {
    showMessage(
        `Coach ${coachNo} saved successfully.${stockSyncWarning}`,
        "warning"
    );
} else {
    showMessage(
        `Coach ${coachNo} saved successfully and Coach Stock synced.`,
        "success"
    );
}


        console.log(
            "SAVE SUCCESS:",
            coach
        );


        /*
           Reset state.
        */

        selectedLine = "";

        selectedPosition = "";

        editingMode = false;

        returnMode = false;

        selectedPulledOutKey = "";

        selectedPulledOutCoach = null;


        /*
           Close modal.
        */

        closeModal();


        /*
           Refresh immediately.
        */

        await loadBoardOnce();


        updateEditButtons();

    }
    catch (error) {

        console.error(
            "================================"
        );

        console.error(
            "SAVE COACH ERROR"
        );

        console.error(
            error
        );

        console.error(
            "================================"
        );


        let message =
            error?.message ||
            "Failed to save coach.";


        if (
            String(message)
                .toLowerCase()
                .includes("permission")
        ) {

            message =
                "Firebase permission denied. Please login again.";

        }


        showMessage(
            message,
            "danger"
        );

    }

}


/* =========================================================
   FIREBASE SAVE COMPATIBILITY
========================================================= */

async function callFirebaseSaveCoach(
    coach
) {

    if (
        typeof firebaseSaveCoach !==
        "function"
    ) {

        throw new Error(
            "firebaseSaveCoach() is not available. Check firebase-board.js."
        );

    }


    /*
       V12:
       firebaseSaveCoach(coach)
    */

    if (
        firebaseSaveCoach.length <= 1
    ) {

        return await firebaseSaveCoach(
            coach
        );

    }


    /*
       Older:
       firebaseSaveCoach(line, position, coach)
    */

    return await firebaseSaveCoach(
        coach.line,
        coach.position,
        coach
    );

}


/* =========================================================
   UPDATE COACH
========================================================= */

async function updateCoach(event) {

    if (event) {

        event.preventDefault();

        event.stopPropagation();

    }


    if (!requireAdmin())
        return;


    const el =
        getModalElements();

const stockChoice =
    document.getElementById("stockShopChoice")?.value || "";
    const coach = {

        shop:
            getShopFromLine(
                clean(
                    el.line?.value
                )
            ),

        line:
            clean(
                el.line?.value
            ),

        position:
            clean(
                el.position?.value
            ),

        coachNo:
            clean(
                el.coachNo?.value
            ),

        coachType:
            clean(
                el.coachType?.value
            ),

        /*
           V15.6
           Status optional.
        */

        status:
            normalizeCoachStatus(
                el.status?.value
            ),

        updatedAt:
            new Date().toISOString()

    };


    if (
        !coach.line ||
        !coach.position ||
        !coach.coachNo ||
        !coach.coachType
    ) {

        showMessage(
            "Please fill all Coach fields.",
            "warning"
        );

        return;

    }


    try {

        await firebaseUpdateCoach(
            coach
        );

let stockSyncWarning = "";

if (stockChoice) {
    try {
        const syncResult =
            await window.syncCoachStockFromBoard({
                coachNo: coach.coachNo,
                line: coach.line,
                classification: stockChoice,
                status: coach.status
            });

        if (
            syncResult?.skipped &&
            syncResult.reason === "STOCK RECORD NOT FOUND"
        ) {
            stockSyncWarning =
                " Board updated; Coach Stock record not found.";
        }

    } catch (stockError) {
        console.error("Stock Sync Error:", stockError);

        stockSyncWarning =
            " Board updated, but Stock sync failed: " +
            stockError.message;
    }
}
        await writeLocalHistory(
            "UPDATE_COACH",
            coach
        );


        showMessage(
            `Coach ${coach.coachNo} updated successfully.`,
            "success"
        );


        closeModal();


        selectedLine = "";

        selectedPosition = "";

        editingMode = false;


        await loadBoardOnce();

        updateEditButtons();

    }
    catch (error) {

        console.error(
            "UPDATE ERROR:",
            error
        );


        showMessage(
            error?.message ||
            "Update failed.",
            "danger"
        );

    }

}


/* =========================================================
   DELETE COACH
========================================================= */

async function deleteCoach(event) {

    if (event) {

        event.preventDefault();

        event.stopPropagation();

    }


    if (!requireAdmin())
        return;


    /* =====================================================
       PULLED OUT DELETE
    ===================================================== */

    if (
        selectedPulledOutCoach &&
        selectedPulledOutKey
    ) {

        const coachNo =
            selectedPulledOutCoach.coachNo ||
            "this coach";


        if (
            !confirm(
                `Delete pulled-out Coach ${coachNo}?`
            )
        ) {

            return;

        }


        try {

            const updates = {};


            updates[
                `${PULLED_OUT_PATH}/${selectedPulledOutKey}`
            ] = null;


            await update(
                ref(database),
                updates
            );


            await writeLocalHistory(
                "DELETE_PULLED_OUT",
                selectedPulledOutCoach
            );


            showMessage(
                `Coach ${coachNo} deleted.`,
                "success"
            );


            returnMode = false;

            selectedPulledOutKey = "";

            selectedPulledOutCoach = null;

            selectedLine = "";

            selectedPosition = "";

            editingMode = false;


            removeEmptyCellHighlight();

            closeModal();

            await loadPulledOutOnce();

            updateEditButtons();

        }
        catch (error) {

            console.error(
                "PULLED OUT DELETE ERROR:",
                error
            );


            showMessage(
                error?.message ||
                "Delete failed.",
                "danger"
            );

        }


        return;

    }


    /* =====================================================
       NORMAL BOARD DELETE
    ===================================================== */

    if (
        !selectedLine ||
        !selectedPosition
    ) {

        showMessage(
            "Coach position missing.",
            "warning"
        );

        return;

    }


    const coach =
        boardData?.[
            selectedLine
        ]?.[
            selectedPosition
        ];


    const coachNo =
        coach?.coachNo ||
        "this coach";


    if (
        !confirm(
            `Delete Coach ${coachNo}?`
        )
    ) {

        return;

    }


    try {

        await firebaseDeleteCoach(
            selectedLine,
            selectedPosition
        );


        await writeLocalHistory(
            "DELETE_COACH",
            {
                ...coach,
                line:
                    selectedLine,
                position:
                    selectedPosition
            }
        );


        showMessage(
            `Coach ${coachNo} deleted.`,
            "success"
        );


        closeModal();


        selectedLine = "";

        selectedPosition = "";

        editingMode = false;


        await loadBoardOnce();

        updateEditButtons();

    }
    catch (error) {

        console.error(
            "DELETE ERROR:",
            error
        );


        showMessage(
            error?.message ||
            "Delete failed.",
            "danger"
        );

    }

}



/* =========================================================
   PULL OUT COACH + AUTOMATIC STOCK UPDATE
========================================================= */

async function pullOutCoach(event) {

    if (event) {
        event.preventDefault();
        event.stopPropagation();
    }

    if (!requireAdmin()) return;

    if (!selectedLine || !selectedPosition) {
        showMessage("Coach position missing.", "warning");
        return;
    }

    const coach =
        boardData?.[selectedLine]?.[selectedPosition];

    if (!coach) {
        showMessage("Coach not found.", "danger");
        return;
    }

    if (
        typeof window.getPullOutDestinations !== "function" ||
        typeof window.prepareCoachStockPullOut !== "function"
    ) {
        showMessage(
            "Coach Stock Integration not loaded.",
            "danger"
        );
        return;
    }

    const destinations = window.getPullOutDestinations();

    const oldModal = document.getElementById(
        "pullOutDestinationModal"
    );

    if (oldModal) oldModal.remove();

    const modal = document.createElement("div");
    modal.id = "pullOutDestinationModal";

    modal.style.cssText = `
        position:fixed;
        inset:0;
        z-index:1000050;
        background:rgba(0,0,0,.75);
        display:flex;
        align-items:center;
        justify-content:center;
        padding:15px;
        box-sizing:border-box;
    `;

    modal.innerHTML = `
        <div style="
            background:white;
            color:#26364b;
            width:100%;
            max-width:480px;
            max-height:90vh;
            overflow:auto;
            padding:22px;
            border-radius:16px;
            box-sizing:border-box;
        ">
            <h2 style="margin-top:0">
                🚆 PULL OUT DESTINATION
            </h2>

            <p>
                Coach Number:
                <strong>${String(coach.coachNo || "")}</strong>
            </p>

            <p>
                Current Shop:
                <strong>${String(coach.shop || getShopFromLine(selectedLine))}</strong>
            </p>

            <label style="display:block;font-weight:bold;margin:15px 0 8px">
                SELECT DESTINATION SHOP
            </label>

           <input
    type="hidden"
    id="pullOutDestination"
    value=""
>

<button
    type="button"
    id="pullOutDestinationButton"
    style="
        width:100%;
        padding:17px;
        border:2px solid #cbd5e1;
        border-radius:10px;
        background:white;
        color:#222;
        font-size:17px;
        text-align:left;
        cursor:pointer;
    "
>
    Select Destination ▼
</button>

            <label style="display:block;font-weight:bold;margin:15px 0 8px">
                PULL OUT DATE
            </label>

            <input id="pullOutDate"
                type="date"
                value="${(() => {
                    const d = new Date();
                    d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
                    return d.toISOString().slice(0,10);
                })()}"
                style="
                    width:100%;
                    padding:14px;
                    box-sizing:border-box;
                    border:1px solid #cbd5e1;
                    border-radius:9px;
                    font-size:16px;
                ">

            <div style="display:flex;gap:10px;margin-top:22px">
                <button id="cancelPullOut"
                    type="button"
                    style="
                        flex:1;
                        padding:14px;
                        border:0;
                        border-radius:9px;
                        background:#64748b;
                        color:white;
                        font-weight:bold;
                    ">
                    CANCEL
                </button>

                <button id="confirmPullOut"
                    type="button"
                    style="
                        flex:1;
                        padding:14px;
                        border:0;
                        border-radius:9px;
                        background:#16834b;
                        color:white;
                        font-weight:bold;
                    ">
                    CONFIRM PULL OUT
                </button>
            </div>
        </div>
    `;

    document.body.appendChild(modal);
    /* =========================================
   IPHONE SAFE DESTINATION PICKER
========================================= */

const destinationButton = modal.querySelector(
    "#pullOutDestinationButton"
);

const destinationInput = modal.querySelector(
    "#pullOutDestination"
);

destinationButton.addEventListener("click", () => {

    const oldPicker = document.getElementById(
        "pullOutShopPicker"
    );

    if (oldPicker) oldPicker.remove();

    const picker = document.createElement("div");

    picker.id = "pullOutShopPicker";

    picker.style.cssText = `
        position:fixed;
        inset:0;
        z-index:1000060;
        background:rgba(0,0,0,.75);
        display:flex;
        align-items:center;
        justify-content:center;
        padding:15px;
        box-sizing:border-box;
    `;

    picker.innerHTML = `
        <div style="
            width:100%;
            max-width:480px;
            max-height:85vh;
            overflow-y:auto;
            background:white;
            border-radius:15px;
            padding:18px;
            box-sizing:border-box;
            color:#26364b;
        ">

            <h2 style="margin-top:0">
                SELECT DESTINATION SHOP
            </h2>

            <div id="pullOutShopOptions"></div>

            <button
                type="button"
                id="closePullOutShopPicker"
                style="
                    width:100%;
                    padding:14px;
                    margin-top:12px;
                    border:0;
                    border-radius:9px;
                    background:#64748b;
                    color:white;
                    font-weight:bold;
                "
            >
                CANCEL
            </button>

        </div>
    `;

    document.body.appendChild(picker);

    const optionsBox = picker.querySelector(
        "#pullOutShopOptions"
    );

    destinations.forEach(shop => {

        const option = document.createElement("button");

        option.type = "button";
        option.textContent = shop;

        option.style.cssText = `
            display:block;
            width:100%;
            padding:16px 12px;
            margin:7px 0;
            border:1px solid #cbd5e1;
            border-radius:9px;
            background:#f8fafc;
            color:#26364b;
            font-size:15px;
            font-weight:bold;
            text-align:left;
            cursor:pointer;
        `;

        option.addEventListener("click", () => {

            destinationInput.value = shop;

            destinationButton.textContent = shop + " ▼";

            destinationButton.style.background = "#e8f5e9";
            destinationButton.style.borderColor = "#16834b";

            picker.remove();

        });

        optionsBox.appendChild(option);
    });

    picker.querySelector(
        "#closePullOutShopPicker"
    ).onclick = () => picker.remove();

    picker.addEventListener("click", event => {
        if (event.target === picker) picker.remove();
    });

});

    modal.querySelector("#cancelPullOut").onclick =
        () => modal.remove();

    modal.addEventListener("click", e => {
        if (e.target === modal) modal.remove();
    });

    modal.querySelector("#confirmPullOut").onclick =
        async () => {

           const newShop = modal.querySelector(
    "#pullOutDestination"
).value.trim();

            const movementDate = modal.querySelector(
                "#pullOutDate"
            ).value;

            if (!newShop || !movementDate) {
                alert("Please select Destination and Date.");
                return;
            }

            const button = modal.querySelector(
                "#confirmPullOut"
            );

            button.disabled = true;
            button.textContent = "PLEASE WAIT...";

            try {

                const now = new Date().toISOString();

                const originalShop =
                    coach.shop ||
                    getShopFromLine(selectedLine);

                const pulledCoach = {
                    ...coach,

                    shop: originalShop,

                    line: selectedLine,
                    position: selectedPosition,

                    originalShop,
                    originalLine: selectedLine,
                    originalPosition: selectedPosition,

                    destinationShop: newShop,
                    pulledOutAt: now,
                    pullOutDate: movementDate,
                    updatedAt: now
                };

                /*
                 Prepare Coach Stock update.
                 Missing Stock record will stop Pull Out.
                */

                const stockUpdates =
                    window.prepareCoachStockPullOut({
                        coachNo: coach.coachNo,
                        newShop,
                        movementDate
                    });

                const updates = {};

                // Remove from Board
                updates[
                    `${BOARD_PATH}/${selectedLine}/${selectedPosition}`
                ] = null;

                // Add to Pulled Out
                const newPulledRef = push(
                    ref(database, PULLED_OUT_PATH)
                );

                updates[
                    `${PULLED_OUT_PATH}/${newPulledRef.key}`
                ] = pulledCoach;

                // Update Coach Stock in SAME Firebase operation
                Object.assign(updates, stockUpdates);

                // Atomic multi-location update
                await update(ref(database), updates);

                await writeLocalHistory(
                    "PULL_OUT",
                    {
                        ...pulledCoach,
                        destinationShop: newShop
                    }
                );

                modal.remove();

                showMessage(
                    `Coach ${coach.coachNo} pulled out successfully. Stock Shop: ${newShop}`,
                    "success"
                );

                returnMode = false;
                selectedPulledOutKey = "";
                selectedPulledOutCoach = null;
                selectedLine = "";
                selectedPosition = "";
                editingMode = false;

                removeEmptyCellHighlight();
                closeModal();

                await loadBoardOnce();
                await loadPulledOutOnce();

                updateEditButtons();

            } catch (error) {

                console.error("PULL OUT ERROR:", error);

                alert(
                    "Pull Out Failed:\n" +
                    (error.message || "Unknown error")
                );

                button.disabled = false;
                button.textContent = "CONFIRM PULL OUT";
            }
        };
}



/* =========================================================
   OPEN PULLED OUT COACH
========================================================= */

function openPulledOutCoach(
    key,
    coach
) {

    if (!coach)
        return;


    if (!requireAdmin())
        return;


    selectedPulledOutKey =
        key;

    selectedPulledOutCoach =
        coach;


    selectedLine = "";

    selectedPosition = "";

    editingMode = false;

    returnMode = false;


    const el =
        getModalElements();


    if (el.shop)
        el.shop.value =
            coach.originalShop ||
            getShopFromLine(
                coach.originalLine ||
                ""
            );


    if (el.line)
        el.line.value =
            coach.originalLine ||
            "";


    if (el.position)
        el.position.value =
            coach.originalPosition ||
            "";


    if (el.coachNo)
        el.coachNo.value =
            coach.coachNo ||
            "";


    if (el.coachType)
        el.coachType.value =
            coach.coachType ||
            "";


    if (el.status)
        el.status.value =
            coach.status ||
            "";


    updateEditButtons();

    showModal();

}


/* =========================================================
   RETURN TO BOARD
========================================================= */

async function returnPulledOutCoach(event) {

    if (event) {

        event.preventDefault();

        event.stopPropagation();

    }


    if (!requireAdmin())
        return;


    if (!selectedPulledOutCoach) {

        showMessage(
            "Please select a pulled-out coach first.",
            "warning"
        );

        return;

    }


    if (!returnMode) {

        returnMode = true;

        selectedLine = "";

        selectedPosition = "";


        closeModal();


        highlightEmptyCells();


        showMessage(
            `Coach ${selectedPulledOutCoach.coachNo || ""}: tap ANY EMPTY BOARD CELL.`,
            "info"
        );


        return;

    }


    if (
        selectedLine &&
        selectedPosition
    ) {

        await executeReturnToBoard(
            selectedLine,
            selectedPosition
        );

        return;

    }


    showMessage(
        "Please tap an EMPTY BOARD CELL.",
        "warning"
    );

}


/* =========================================================
   BOARD LISTENER
========================================================= */

function listenBoard() {

    onValue(

        ref(
            database,
            BOARD_PATH
        ),

        snapshot => {

            boardData =
                snapshot.exists()
                    ? snapshot.val()
                    : {};


            drawBoard();

            updateCounters();

            updateLastUpdate();

        },

        error => {

            console.error(
                "BOARD LISTENER ERROR:",
                error
            );


            showMessage(
                error?.message ||
                "Firebase board listener error.",
                "danger"
            );

        }

    );

}


/* =========================================================
   LOAD BOARD ONCE
========================================================= */

async function loadBoardOnce() {

    try {

        const snapshot =
            await get(
                ref(
                    database,
                    BOARD_PATH
                )
            );


        boardData =
            snapshot.exists()
                ? snapshot.val()
                : {};


        drawBoard();

        updateCounters();

    }
    catch (error) {

        console.error(
            "LOAD BOARD ERROR:",
            error
        );

        showMessage(
            error?.message ||
            "Unable to load board.",
            "danger"
        );

    }

}


/* =========================================================
   PULLED OUT LISTENER
========================================================= */

function listenPulledOut() {

    onValue(

        ref(
            database,
            PULLED_OUT_PATH
        ),

        snapshot => {

            pulledOutData =
                snapshot.exists()
                    ? snapshot.val()
                    : {};


            drawPulledOutList();

        },

        error => {

            console.error(
                "PULLED OUT LISTENER ERROR:",
                error
            );

        }

    );

}


/* =========================================================
   LOAD PULLED OUT ONCE
========================================================= */

async function loadPulledOutOnce() {

    try {

        const snapshot =
            await get(
                ref(
                    database,
                    PULLED_OUT_PATH
                )
            );


        pulledOutData =
            snapshot.exists()
                ? snapshot.val()
                : {};


        drawPulledOutList();

    }
    catch (error) {

        console.error(
            "LOAD PULLED OUT ERROR:",
            error
        );

    }

}


/* =========================================================
   DRAW BOARD
========================================================= */

function drawBoard() {

    const cells =
        document.querySelectorAll(
            "td[id]"
        );


    cells.forEach(
        cell => {

            if (!isBoardCell(cell))
                return;


            const card =
                cell.querySelector(
                    ".coach-card"
                );


            if (card) {

                card.innerHTML = "";

                card.className =
                    "coach-card";

            }


            cell.classList.remove(
                "occupied-cell"
            );

            cell.classList.remove(
                "empty-cell"
            );

            cell.classList.remove(
                "return-target"
            );

            cell.classList.remove(
                "return-selected"
            );

            cell.removeAttribute(
                "title"
            );

            removeStatusClasses(
                cell
            );

        }
    );


    Object.keys(
        boardData || {}
    ).forEach(
        line => {

            const lineData =
                boardData[line];


            if (
                !lineData ||
                typeof lineData !== "object"
            ) {

                return;

            }


            Object.keys(
                lineData
            ).forEach(
                position => {

                    const coach =
                        lineData[position];


                    if (!coach)
                        return;


                    const cell =
                        document.getElementById(
                            makeCellId(
                                line,
                                position
                            )
                        );


                    if (!cell)
                        return;


                    renderCoach(
                        cell,
                        coach,
                        line,
                        position
                    );

                }
            );

        }
    );


    getAllBoardCells().forEach(
        cell => {

            const location =
                getCellLocation(
                    cell
                );


            if (!location)
                return;


            const coach =
                boardData?.[
                    location.line
                ]?.[
                    location.position
                ];


            if (!coach) {

                cell.classList.add(
                    "empty-cell"
                );

            }

        }
    );


    if (returnMode) {

        highlightEmptyCells();

    }


    updateCounters();

}


/* =========================================================
   RENDER COACH
========================================================= */

function renderCoach(
    cell,
    coach,
    line,
    position
) {

    let card =
        cell.querySelector(
            ".coach-card"
        );


    if (!card) {

        card =
            document.createElement(
                "div"
            );

        card.className =
            "coach-card";

        cell.appendChild(
            card
        );

    }


    const coachNo =
        escapeHTML(
            coach.coachNo || ""
        );


    const coachType =
        escapeHTML(
            coach.coachType || ""
        );


    const status =
        escapeHTML(
            coach.status || ""
        );


    card.innerHTML = `

        <div class="coach-number">
            ${coachNo}
        </div>

        <div class="coach-type">
            ${coachType}
        </div>

        <div class="coach-status">
            ${status}
        </div>

    `;


    card.title =
        `${coachNo} | ${coachType} | ${status}`;


    cell.classList.add(
        "occupied-cell"
    );


    cell.classList.remove(
        "empty-cell"
    );


    applyStatusColour(
        cell,
        status
    );

}


/* =========================================================
   REMOVE STATUS CLASSES
========================================================= */

function removeStatusClasses(
    cell
) {

    [
        "status-select",
        "status-",
        "status---",
        "status-1",
        "status-po",
        "status-npo",
        "status-s",
        "status-lm",
        "status-med",
        "status-rl",
        "status-r1",
        "status-rs",
        "status-l",
        "status-hvy"
    ].forEach(
        cls => {

            cell.classList.remove(
                cls
            );

        }
    );

}


/* =========================================================
   STATUS COLOUR
========================================================= */

function applyStatusColour(
    cell,
    status
) {

    removeStatusClasses(
        cell
    );


    const value =
        clean(
            status
        ).toUpperCase();


    const map = {

        "SELECT":
            "status-",

        "--":
            "status---",

        "1":
            "status-1",

        PO:
            "status-po",
            NPO:
            "status-npo",

        S:
            "status-s",

        LM:
            "status-lm",

        MED:
            "status-med",

        RL:
            "status-rl",

        R1:
            "status-r1",

        RS:
            "status-rs",

        L:
            "status-l",

        HVY:
            "status-hvy"

    };


    if (map[value]) {

        cell.classList.add(
            map[value]
        );

    }

}

function clearClickMoveSelection() {
    clickMoveSource = null;

    document.querySelectorAll(".click-move-selected")
        .forEach(cell => {
            cell.classList.remove("click-move-selected");
        });
}

function openCoachActionPicker(source) {

    const coach =
        boardData?.[source.line]?.[source.position];

    if (!coach || !requireAdmin()) return;

    document.getElementById("boardCoachActionPicker")?.remove();

    const modal = document.createElement("div");
    modal.id = "boardCoachActionPicker";

    modal.style.cssText = `
        position:fixed;
        inset:0;
        z-index:100000;
        background:rgba(0,0,0,.65);
        display:flex;
        align-items:center;
        justify-content:center;
        padding:15px;
    `;

    const box = document.createElement("div");

    box.style.cssText = `
        width:100%;
        max-width:420px;
        background:white;
        padding:22px;
        border-radius:15px;
        color:#172033;
    `;

    const title = document.createElement("h3");
    title.textContent = "COACH OPTIONS";

    const info = document.createElement("p");
    info.textContent =
        `Coach ${coach.coachNo} | ${source.line} / ${source.position}`;

    function addButton(label, color, action) {

        const btn = document.createElement("button");

        btn.type = "button";
        btn.textContent = label;

        btn.style.cssText = `
            width:100%;
            padding:15px;
            margin:7px 0;
            border:0;
            border-radius:8px;
            background:${color};
            color:white;
            font-weight:bold;
            font-size:15px;
        `;

        btn.onclick = action;

        box.appendChild(btn);
    }

    addButton("EDIT COACH DETAILS", "#1769aa", () => {
        modal.remove();
        clearClickMoveSelection();

        openCoachModal(
            source.line,
            source.position,
            coach
        );
    });

    addButton("PULL OUT", "#d58a16", () => {
        modal.remove();
        clearClickMoveSelection();

        selectedLine = source.line;
        selectedPosition = source.position;

        selectedPulledOutCoach = null;
        selectedPulledOutKey = "";

        returnMode = false;
        editingMode = false;
        searchViewMode = false;

        pullOutCoach();
    });

    addButton("CHANGE SHOP / LINE POSITION", "#16834b", () => {
        modal.remove();

        openBoardDestinationPicker(source);
    });

    addButton("CANCEL", "#64748b", () => {
        modal.remove();
        clearClickMoveSelection();
    });

    box.prepend(info);
    box.prepend(title);

    modal.appendChild(box);
    document.body.appendChild(modal);
}


/* =========================================================
   UPDATE COUNTERS
========================================================= */

function updateCounters() {

    const TOTAL_BOARD_CAPACITY =
        TOTAL_CAPACITY;


    let occupiedCoach = 0;


    const boardCells =
        getAllBoardCells();


    boardCells.forEach(
        cell => {

            const location =
                getCellLocation(
                    cell
                );


            if (!location)
                return;


            const coach =
                boardData?.[
                    location.line
                ]?.[
                    location.position
                ];


            if (
                coach &&
                typeof coach === "object" &&
                clean(
                    coach.coachNo
                ) !== ""
            ) {

                occupiedCoach++;

            }

        }
    );


    const totalCoach =
        TOTAL_BOARD_CAPACITY;


    const freeCoach =
        Math.max(
            0,
            TOTAL_BOARD_CAPACITY -
            occupiedCoach
        );


    const totalEl =
        document.getElementById(
            "totalCoach"
        );


    const occupiedEl =
        document.getElementById(
            "occupiedCoach"
        );


    const freeEl =
        document.getElementById(
            "freeCoach"
        );


    if (totalEl) {

        totalEl.textContent =
            String(
                totalCoach
            );

    }


    if (occupiedEl) {

        occupiedEl.textContent =
            String(
                occupiedCoach
            );

    }


    if (freeEl) {

        freeEl.textContent =
            String(
                freeCoach
            );

    }

}


/* =========================================================
   BOARD CELL INITIALIZATION
========================================================= */

function initializeBoardCells() {

    const cells =
        getAllBoardCells();


    cells.forEach(
        cell => {

            cell.addEventListener(
                "click",
                event => {

                    if (isLongPress) {

                        isLongPress = false;

                        return;

                    }


                    const location =
                        getCellLocation(
                            cell
                        );


                    if (!location)
                        return;


                    const {
                        line,
                        position
                    } = location;


                    if (returnMode) {

                        handleReturnCellClick(
                            cell,
                            line,
                            position
                        );

                        return;

                    }


                    const coach =
                        boardData?.[
                            line
                        ]?.[
                            position
                        ];


                    

if (coach) {

    if (adminLoggedIn) {

        clearClickMoveSelection();

        openCoachActionPicker({
            line: line,
            position: position
        });

    } else {

        // Normal User: View Only
        openSearchCoachDetails(
            line,
            position,
            coach
        );

    }

    return;
}




                    /*
                       Empty cell:
                       Open NEW coach modal.
                       Modal open হওয়ার পরে
                       Coach No auto focus হবে।
                    */

                    openNewCoachModal(
                        line,
                        position
                    );

                }
            );


            /* =================================================
               MOBILE LONG PRESS
            ================================================= */

            cell.addEventListener(
                "touchstart",
                () => {

                    isLongPress = false;

                    clearTimeout(
                        longPressTimer
                    );


                    longPressTimer =
                        setTimeout(
                            () => {

                                isLongPress = true;

                                startMobileDrag(
                                    cell
                                );

                            },
                            350
                        );

                },
                {
                    passive: true
                }
            );


            cell.addEventListener(
                "touchend",
                () => {

                    clearTimeout(
                        longPressTimer
                    );

                }
            );


            cell.addEventListener(
                "touchcancel",
                () => {

                    clearTimeout(
                        longPressTimer
                    );

                }
            );


            cell.addEventListener(
                "touchmove",
                () => {

                    clearTimeout(
                        longPressTimer
                    );

                },
                {
                    passive: true
                }
            );

        }
    );

}


/* =========================================================
   RETURN CELL CLICK
========================================================= */

async function handleReturnCellClick(
    cell,
    line,
    position
) {

    if (!returnMode)
        return;


    if (!selectedPulledOutCoach) {

        showMessage(
            "No pulled-out coach selected.",
            "warning"
        );

        return;

    }


    line = clean(line);

    position = clean(position);


    if (!line || !position) {

        showMessage(
            "Invalid board cell.",
            "danger"
        );

        return;

    }


    const targetCoach =
        boardData?.[
            line
        ]?.[
            position
        ];


    if (targetCoach) {

        showMessage(
            `${line} / ${position} is occupied. Please tap another EMPTY cell.`,
            "warning"
        );

        return;

    }


    document
        .querySelectorAll(
            ".return-selected"
        )
        .forEach(
            item => {

                item.classList.remove(
                    "return-selected"
                );

            }
        );


    cell.classList.add(
        "return-selected"
    );


    selectedLine = line;

    selectedPosition = position;


    await executeReturnToBoard(
        line,
        position
    );

}


/* =========================================================
   EXECUTE RETURN TO BOARD
========================================================= */

async function executeReturnToBoard(
    newLine,
    newPosition
) {

    if (!requireAdmin())
        return;


    if (!selectedPulledOutCoach) {

        showMessage(
            "No pulled-out coach selected.",
            "warning"
        );

        return;

    }


    const pulledKey =
        clean(
            selectedPulledOutKey
        );


    if (!pulledKey) {

        showMessage(
            "Pulled-out coach ID is missing.",
            "danger"
        );

        return;

    }


    newLine = clean(
        newLine
    );

    newPosition = clean(
        newPosition
    );


    if (!newLine || !newPosition) {

        showMessage(
            "Invalid return target.",
            "danger"
        );

        return;

    }


    const existingCoach =
        boardData?.[
            newLine
        ]?.[
            newPosition
        ];


    if (existingCoach) {

        showMessage(
            `${newLine} / ${newPosition} is already occupied.`,
            "warning"
        );

        return;

    }


    const coach =
        selectedPulledOutCoach;


    const now =
        new Date().toISOString();


    const returnedCoach = {

        ...coach,

        shop:
            getShopFromLine(
                newLine
            ),

        line:
            newLine,

        position:
            newPosition,

        originalShop:
            coach.originalShop ||
            getShopFromLine(
                coach.originalLine ||
                ""
            ),

        originalLine:
            coach.originalLine ||
            "",

        originalPosition:
            coach.originalPosition ||
            "",

        returnedAt:
            now,

        updatedAt:
            now

    };


    const boardTargetPath =
        `${BOARD_PATH}/${newLine}/${newPosition}`;


    const pulledOutPath =
        `${PULLED_OUT_PATH}/${pulledKey}`;


    const updates = {};


    updates[
        boardTargetPath
    ] =
        returnedCoach;


    updates[
        pulledOutPath
    ] =
        null;


    try {

        await update(
            ref(database),
            updates
        );


        await writeLocalHistory(
            "RETURN_TO_BOARD",
            returnedCoach
        );


        returnMode = false;

        selectedLine = "";

        selectedPosition = "";

        selectedPulledOutKey = "";

        selectedPulledOutCoach = null;

        editingMode = false;


        removeEmptyCellHighlight();


        await loadBoardOnce();

        await loadPulledOutOnce();


        showMessage(
            `Coach ${coach.coachNo || ""} returned to ${newLine} / ${newPosition}.`,
            "success"
        );

    }
    catch (error) {

        console.error(
            "RETURN TO BOARD ERROR:",
            error
        );


        returnMode = true;

        highlightEmptyCells();


        showMessage(
            error?.message ||
            "Return to board failed.",
            "danger"
        );

    }

}


/* =========================================================
   HIGHLIGHT EMPTY CELLS
========================================================= */

function highlightEmptyCells() {

    const cells =
        getAllBoardCells();


    cells.forEach(
        cell => {

            cell.classList.remove(
                "return-target"
            );


            const location =
                getCellLocation(
                    cell
                );


            if (!location)
                return;


            const coach =
                boardData?.[
                    location.line
                ]?.[
                    location.position
                ];


            if (!coach) {

                cell.classList.add(
                    "return-target"
                );

            }

        }
    );

}


/* =========================================================
   REMOVE EMPTY CELL HIGHLIGHT
========================================================= */

function removeEmptyCellHighlight() {

    document
        .querySelectorAll(
            ".return-target"
        )
        .forEach(
            cell => {

                cell.classList.remove(
                    "return-target"
                );

            }
        );


    document
        .querySelectorAll(
            ".return-selected"
        )
        .forEach(
            cell => {

                cell.classList.remove(
                    "return-selected"
                );

            }
        );

}


/* =========================================================
   DRAG & DROP
========================================================= */

function initializeDragDrop() {

    const cells =
        getAllBoardCells();


    cells.forEach(
        cell => {

            cell.setAttribute(
                "draggable",
                "true"
            );


            cell.addEventListener(
                "dragstart",
                event => {

                    if (!adminLoggedIn) {

                        event.preventDefault();

                        return;

                    }


                    if (returnMode) {

                        event.preventDefault();

                        return;

                    }


                    const location =
                        getCellLocation(
                            cell
                        );


                    if (!location)
                        return;


                    const coach =
                        boardData?.[
                            location.line
                        ]?.[
                            location.position
                        ];


                    if (!coach) {

                        event.preventDefault();

                        return;

                    }


                    dragSource = location;


                    if (event.dataTransfer) {

                        event.dataTransfer.effectAllowed =
                            "move";

                        event.dataTransfer.setData(
                            "text/plain",
                            JSON.stringify(
                                location
                            )
                        );

                    }


                    cell.classList.add(
                        "dragging"
                    );

                }
            );


            cell.addEventListener(
                "dragend",
                () => {

                    cell.classList.remove(
                        "dragging"
                    );


                    document
                        .querySelectorAll(
                            ".drag-over"
                        )
                        .forEach(
                            item => {

                                item.classList.remove(
                                    "drag-over"
                                );

                            }
                        );


                    dragSource = null;

                }
            );


            cell.addEventListener(
                "dragover",
                event => {

                    event.preventDefault();


                    if (
                        dragSource &&
                        !returnMode
                    ) {

                        cell.classList.add(
                            "drag-over"
                        );

                    }

                }
            );


            cell.addEventListener(
                "dragleave",
                () => {

                    cell.classList.remove(
                        "drag-over"
                    );

                }
            );


            cell.addEventListener(
                "drop",
                async event => {

                    event.preventDefault();


                    cell.classList.remove(
                        "drag-over"
                    );


                    if (!dragSource)
                        return;


                    if (returnMode)
                        return;


                    const target =
                        getCellLocation(
                            cell
                        );


                    if (!target)
                        return;


                    if (
                        dragSource.line ===
                            target.line &&
                        dragSource.position ===
                            target.position
                    ) {

                        return;

                    }


                    await moveCoachFromDrag(
                        dragSource,
                        target
                    );


                    dragSource = null;

                }
            );

        }
    );

}


/* =========================================================
   DRAG MOVE
========================================================= */

async function moveCoachFromDrag(source, target) {

    if (!requireAdmin()) return;

    if (returnMode) {
        showMessage(
            "Please exit RETURN MODE before moving a coach.",
            "warning"
        );
        return;
    }

    const sourceCoach =
        boardData?.[source.line]?.[source.position];

    if (!sourceCoach) {
        showMessage("Source Coach not found.", "danger");
        return;
    }

    const targetCoach =
        boardData?.[target.line]?.[target.position] || null;

    try {
        // Source coach destination classification
        const sourceChoice =
            await window.chooseBoardStockClassification(
                target.line,
                sourceCoach.coachNo
            );

        if (sourceChoice === null) return;

        // If occupied, target coach moves to source line
        let targetChoice = "";

        if (targetCoach) {
            targetChoice =
                await window.chooseBoardStockClassification(
                    source.line,
                    targetCoach.coachNo
                );

            if (targetChoice === null) return;
        }

        // First complete Board movement
        const result = await updateCoachPosition(
            source.line,
            source.position,
            target.line,
            target.position
        );

        // Then sync Stock separately
        const syncErrors = [];

        try {
            await window.syncCoachStockFromBoard({
                coachNo: sourceCoach.coachNo,
                line: target.line,
                classification: sourceChoice,
                status: sourceCoach.status,
                movementType: result?.action === "SWAP"
                    ? "BOARD SWAP"
                    : "BOARD DRAG MOVE"
            });
        } catch (error) {
            syncErrors.push(error.message);
        }

        if (targetCoach && result?.action === "SWAP") {
            try {
                await window.syncCoachStockFromBoard({
                    coachNo: targetCoach.coachNo,
                    line: source.line,
                    classification: targetChoice,
                    status: targetCoach.status,
                    movementType: "BOARD SWAP"
                });
            } catch (error) {
                syncErrors.push(error.message);
            }
        }

        if (syncErrors.length) {
            showMessage(
                "Board movement successful, but Stock sync needs attention: " +
                syncErrors.join("; "),
                "warning"
            );
        } else {
            showMessage(
                result?.action === "SWAP"
                    ? "Coach positions swapped. Stock classification synchronized."
                    : "Coach moved. Stock classification synchronized.",
                "success"
            );
        }

    } catch (error) {
        console.error("MOVE ERROR:", error);

        showMessage(
            error?.message || "Move failed.",
            "danger"
        );
    }
}



/* =========================================================
   MOBILE DRAG - IPHONE SAFARI FIX
   VERSION 15.7 FINAL
========================================================= */

function startMobileDrag(cell) {

    if (!requireAdmin()) return;

    if (returnMode) {
        showMessage(
            "Please exit RETURN MODE before moving a coach.",
            "warning"
        );
        return;
    }

    const source = getCellLocation(cell);

    if (!source) return;

    const sourceCoach =
        boardData?.[source.line]?.[source.position];

    if (!sourceCoach) return;

    // Remove previous pending move
    if (mobileDragHandler) {
        document.removeEventListener(
            "click",
            mobileDragHandler,
            true
        );

        mobileDragHandler = null;
    }

    clearTimeout(mobileDragTimeout);

    dragSource = source;

    showMessage(
        `Coach ${sourceCoach.coachNo}: selected. Now tap the destination cell.`,
        "info"
    );

    // Listen immediately for iPhone Safari click
    mobileDragHandler = event => {

        const targetElement =
            event.target?.closest?.("td[id]");

        if (!targetElement) return;

        if (!isBoardCell(targetElement)) return;

        const target = getCellLocation(targetElement);

        if (!target || !dragSource) return;

        // Ignore source cell click
        if (
            target.line === dragSource.line &&
            target.position === dragSource.position
        ) {
            return;
        }

        // Stop destination click from opening edit modal
        event.preventDefault();
        event.stopPropagation();
        event.stopImmediatePropagation();

        const moveFrom = dragSource;

        dragSource = null;

        document.removeEventListener(
            "click",
            mobileDragHandler,
            true
        );

        mobileDragHandler = null;

        clearTimeout(mobileDragTimeout);

        // Perform MOVE / SWAP
        void moveCoachFromDrag(moveFrom, target);
    };

    document.addEventListener(
        "click",
        mobileDragHandler,
        true
    );

    // Cancel if destination is not selected within 30 seconds
    mobileDragTimeout = setTimeout(() => {

        if (mobileDragHandler) {

            document.removeEventListener(
                "click",
                mobileDragHandler,
                true
            );

            mobileDragHandler = null;
            dragSource = null;

            showMessage(
                "Coach move cancelled. Please long-press again.",
                "warning"
            );
        }

    }, 30000);
}


/* =========================================================
   SEARCH
========================================================= */


function initializeSearch() {

    const box = document.getElementById("searchBox");
    const container = document.getElementById("searchResult");

    if (!box || !container) return;

    function adjustSearchHeight() {

        const viewport = window.visualViewport;

        if (!viewport) return;

        const inputBottom =
            box.getBoundingClientRect().bottom;

        const available =
            viewport.height -
            (inputBottom - viewport.offsetTop) - 20;

        container.style.maxHeight =
            Math.max(130, available) + "px";

        container.style.overflowY = "auto";
        container.style.webkitOverflowScrolling = "touch";
    }

    box.addEventListener("focus", () => {

        setTimeout(() => {

            box.scrollIntoView({
                behavior: "smooth",
                block: "start"
            });

            adjustSearchHeight();

        }, 300);

    });

    if (window.visualViewport) {

        window.visualViewport.addEventListener(
            "resize",
            adjustSearchHeight
        );

        window.visualViewport.addEventListener(
            "scroll",
            adjustSearchHeight
        );
    }

    box.addEventListener("input", debounce(event => {

        const keyword = clean(event.target.value);

        if (!keyword) {

            clearSearchResults();
            clearCellHighlights();
            return;
        }

        performSearch(keyword);

        setTimeout(adjustSearchHeight, 50);

    }, 200));

    box.addEventListener("blur", () => {

        setTimeout(() => {

            container.style.maxHeight = "45vh";

        }, 300);

    });

}



/* =========================================================
   SEARCH FUNCTION
========================================================= */

async function performSearch(
    keyword
) {

    const results = [];


    Object.keys(
        boardData || {}
    ).forEach(
        line => {

            const lineData =
                boardData[line];


            if (
                !lineData ||
                typeof lineData !== "object"
            ) {

                return;

            }


            Object.keys(
                lineData
            ).forEach(
                position => {

                    const coach =
                        lineData[position];


                    if (!coach)
                        return;


                    const searchable = [

                        coach.coachNo,

                        coach.coachType,

                        coach.status,

                        getShopFromLine(
                            line
                        ),

                        line,

                        position

                    ]
                        .join(" ")
                        .toLowerCase();


                    if (
                        searchable.includes(
                            keyword.toLowerCase()
                        )
                    ) {

                        results.push({

                            line,

                            position,

                            coach

                        });

                    }

                }
            );

        }
    );


    showSearchResults(
        results
    );


    clearCellHighlights();


    results.forEach(
        result => {

            const cell =
                document.getElementById(
                    makeCellId(
                        result.line,
                        result.position
                    )
                );


            if (cell) {

                cell.classList.add(
                    "search-highlight"
                );

            }

        }
    );


    

}





/* =========================================================
   SEARCH DETAILS DISPLAY
   VERSION 15.7 PREMIUM DESIGN
   COMPACT COACH CARD
   LINE / POSITION = N7/D1
   NO POPUP / NO CLICK REQUIRED
========================================================= */

function showSearchResults(results) {

    const container = document.getElementById("searchResult");

    if (!container) return;

    if (!results || !results.length) {
        container.innerHTML = `
            <div class="alert alert-warning mt-2 mb-2">
                <strong>No Coach Found</strong>
            </div>
        `;
        return;
    }

    container.innerHTML = `
        <div class="card border-primary shadow mt-2 mb-3"
             style="border-radius:16px; overflow:hidden;">

            <!-- BLUE HEADER -->
            <div class="card-header text-white px-3 py-3"
                 style="background:linear-gradient(120deg,#1684ff,#0047d9);">

                <div class="d-flex justify-content-between align-items-center">

                    <strong class="fs-5">
                        <i class="bi bi-search me-2"></i>
                        SEARCH RESULTS
                    </strong>

                    <span class="badge rounded-pill bg-light text-primary px-3 py-2">
                        ${results.length} FOUND
                    </span>

                </div>
            </div>

            <div class="card-body p-2">

                ${results.map((result, index) => {

                    const coach = result.coach || {};

                    const coachNo =
                        escapeHTML(coach.coachNo || "N/A");

                    const coachType =
                        escapeHTML(coach.coachType || "N/A");

                    const status =
                        escapeHTML(coach.status || "Not Available");

                    const shop =
                        escapeHTML(
                            coach.shop || getShopFromLine(result.line) || "N/A"
                        );

                    const line =
                        escapeHTML(result.line || "");

                    const position =
                        escapeHTML(result.position || "");

                    const linePosition =
                        [line, position].filter(Boolean).join("/") || "N/A";

                    return `

                        <div class="rounded-4 p-3 mb-2 search-result-card"
     data-search-index="${index}"
     role="button"
     tabindex="0"
     style="cursor:pointer;"
                             style="
                                background:#ffffff;
                                border:1.5px solid #c9ddff;
                                box-shadow:0 3px 10px rgba(0,80,180,.10);
                             ">

                            <!-- COACH NUMBER -->
                            <div class="d-flex justify-content-between
                                        align-items-center mb-3">

                                <div class="d-flex align-items-center gap-3">

                                    <div class="rounded-circle d-flex
                                                align-items-center justify-content-center"
                                         style="
                                            width:55px;
                                            height:55px;
                                            background:#e5efff;
                                            color:#0758d8;
                                            flex-shrink:0;
                                         ">

                                     <span style="font-size:30px;">🚆</span>

                                    </div>

                                    <div>
                                        <div class="text-muted small">
                                            COACH NUMBER
                                        </div>

                                        <div class="fw-bold text-primary"
                                             style="
                                                font-size:clamp(22px,5vw,34px);
                                                line-height:1.2;
                                                overflow-wrap:anywhere;
                                             ">
                                            ${coachNo}
                                        </div>
                                    </div>

                                </div>

                                <span class="badge bg-primary rounded-pill px-3 py-2">
                                    FOUND
                                </span>

                            </div>

                            <!-- DETAILS ROW -->
                            <div class="row g-0 rounded-3 py-3"
                                 style="background:#edf4ff;">

                                <div class="col-4 px-2 border-end">

                                    <div class="text-muted small">
                                        SHOP
                                    </div>

                                    <div class="fw-bold text-dark"
                                         style="font-size:clamp(13px,3.5vw,19px);
                                                overflow-wrap:anywhere;">
                                        ${shop}
                                    </div>

                                </div>

                                <div class="col-4 px-2 border-end">

                                    <div class="text-muted small">
                                        LINE/POSITION
                                    </div>

                                    <div class="fw-bold text-primary"
                                         style="font-size:clamp(13px,3.5vw,19px);
                                                overflow-wrap:anywhere;">
                                        ${linePosition}
                                    </div>

                                </div>

                                <div class="col-4 px-2">

                                    <div class="text-muted small">
                                        COACH TYPE
                                    </div>

                                    <div class="fw-bold text-dark"
                                         style="font-size:clamp(13px,3.5vw,19px);
                                                overflow-wrap:anywhere;">
                                        ${coachType}
                                    </div>

                                </div>

                            </div>

                            <!-- STATUS STRIP -->
                            <div class="d-flex justify-content-between
                                        align-items-center rounded-3 mt-2 px-3 py-2"
                                 style="background:#dcf8e8;">

                                <strong class="text-success fs-6">
                                    <i class="bi bi-check-circle-fill me-1"></i>
                                    STATUS
                                </strong>

                                <span class="badge bg-success px-3 py-2 fs-6">
                                    ${status}
                                </span>

                            </div>

                        </div>

                    `;

                }).join("")}

            </div>
        </div>
    `;
    
container.querySelectorAll(
    ".search-result-card"
).forEach(card => {

    card.addEventListener("click", () => {

        const index = Number(
            card.dataset.searchIndex
        );

        const result = results[index];

        if (!result || !result.coach) return;

        document.getElementById("searchBox")?.blur();

        openSearchCoachDetails(
            result.line,
            result.position,
            result.coach
        );

    });

});


}


/* =========================================================
   CLEAR SEARCH RESULTS
========================================================= */

function clearSearchResults() {

    const container =
        document.getElementById(
            "searchResult"
        );


    if (container) {

        container.innerHTML = "";

    }

}


/* =========================================================
   CLEAR CELL HIGHLIGHTS
========================================================= */

function clearCellHighlights() {

    document
        .querySelectorAll(
            ".search-highlight"
        )
        .forEach(
            cell => {

                cell.classList.remove(
                    "search-highlight"
                );

            }
        );

}


/* =========================================================
   PULLED OUT LIST
   VERSION 15.7
   RETURN + DELETE BUTTON
========================================================= */

function drawPulledOutList(filter = "") {

    const tbody =
        document.getElementById("pulledOutList");

    const countElement =
        document.getElementById("pulledOutCount");

    const searchCount =
        document.getElementById("pulledOutSearchCount");

    if (!tbody) return;

    const all = Object.entries(pulledOutData || {});

    if (countElement) {
        countElement.textContent = all.length;
    }

    const keyword = clean(filter).toLowerCase();

    const filtered = all.filter(([key, coach]) => {

        if (!keyword) return true;

        const text = [
            coach?.coachNo,
            coach?.coachType,
            coach?.status,
            coach?.originalShop,
            coach?.originalLine,
            coach?.originalPosition,
            key
        ].join(" ").toLowerCase();

        return text.includes(keyword);
    });

    if (searchCount) {
        searchCount.textContent =
            keyword ? `${filtered.length} found` : "";
    }

    if (!filtered.length) {

        tbody.innerHTML = `
            <tr>
                <td colspan="7"
                    class="text-center text-muted">
                    No pulled-out coaches.
                </td>
            </tr>
        `;

        return;
    }

    tbody.innerHTML = filtered.map(([key, coach]) => {

        const time = formatDateTime(coach?.pulledOutAt);

        return `
            <tr>

                <td>
                    <strong>
                        ${escapeHTML(coach?.coachNo || "")}
                    </strong>
                </td>

                <td>
                    ${escapeHTML(coach?.coachType || "")}
                </td>

                <td>
                    ${escapeHTML(coach?.status || "")}
                </td>

                <td>
                    ${escapeHTML(coach?.originalShop || "")}
                </td>

                <td>
                    ${escapeHTML(
                        `${coach?.originalLine || ""} / ${coach?.originalPosition || ""}`
                    )}
                </td>

                <td>
                    ${escapeHTML(time)}
                </td>

                <td class="text-nowrap">

                    <button
                        type="button"
                        class="btn btn-sm btn-success pulled-return-btn"
                        data-key="${escapeAttribute(key)}">
                        ↩ RETURN
                    </button>

                    <button
                        type="button"
                        class="btn btn-sm btn-danger pulled-delete-btn"
                        data-key="${escapeAttribute(key)}">
                        <i class="bi bi-trash"></i>
                        DELETE
                    </button>

                </td>

            </tr>
        `;

    }).join("");


    /* RETURN BUTTON */

    tbody.querySelectorAll(".pulled-return-btn").forEach(button => {

        button.addEventListener("click", event => {

            event.preventDefault();

            const key = button.dataset.key;

            const coach = pulledOutData?.[key];

            if (!coach) return;

            openPulledOutCoach(key, coach);

        });

    });


    /* DELETE BUTTON */

    tbody.querySelectorAll(".pulled-delete-btn").forEach(button => {

        button.addEventListener("click", event => {

            event.preventDefault();

            const key = button.dataset.key;

            deletePulledOutFromList(key);

        });

    });

}


/* =========================================================
   DELETE PULLED OUT COACH FROM LIST
   VERSION 15.7
========================================================= */

async function deletePulledOutFromList(key) {

    if (!requireAdmin()) return;

    const coach = pulledOutData?.[key];

    if (!coach) {

        showMessage(
            "Pulled Out Coach not found.",
            "warning"
        );

        return;
    }

    const coachNo = coach.coachNo || "Unknown";

    if (!confirm(
        `Are you sure you want to permanently DELETE Coach ${coachNo}?`
    )) {
        return;
    }

    try {

        const updates = {};

        updates[
            `${PULLED_OUT_PATH}/${key}`
        ] = null;

        await update(ref(database), updates);

        await writeLocalHistory(
            "DELETE_PULLED_OUT",
            coach
        );

        if (selectedPulledOutKey === key) {

            returnMode = false;
            selectedPulledOutKey = "";
            selectedPulledOutCoach = null;
            selectedLine = "";
            selectedPosition = "";
            editingMode = false;

            removeEmptyCellHighlight();

            closeModal();

            updateEditButtons();
        }

        await loadPulledOutOnce();

        showMessage(
            `Coach ${coachNo} permanently deleted.`,
            "success"
        );

    }
    catch (error) {

        console.error(
            "PULLED OUT LIST DELETE ERROR:",
            error
        );

        showMessage(
            error?.message || "Delete failed.",
            "danger"
        );

    }

}

/* =========================================================
   PULLED OUT SEARCH
========================================================= */

function initializePulledOutSearch() {

    const box =
        document.getElementById(
            "pulledOutSearchBox"
        );


    if (!box)
        return;


    box.addEventListener(
        "input",
        debounce(
            event => {

                drawPulledOutList(
                    event.target.value
                );

            },
            150
        )
    );

}


/* =========================================================
   DATABASE STATUS
========================================================= */

function listenDatabaseStatus() {

    onValue(

        ref(
            database,
            ".info/connected"
        ),

        snapshot => {

            const connected =
                snapshot.val() === true;


            updateDatabaseStatus(
                connected
            );

        },

        error => {

            console.error(
                "DATABASE STATUS ERROR:",
                error
            );


            updateDatabaseStatus(
                false
            );

        }

    );

}


/* =========================================================
   DATABASE STATUS UI
========================================================= */

function updateDatabaseStatus(
    connected
) {

    const status =
        document.getElementById(
            "databaseStatus"
        );


    const footer =
        document.getElementById(
            "footerDatabase"
        );


    if (connected) {

        if (status) {

            status.innerHTML = `
                <span class="badge bg-success">
                    ● Connected
                </span>
            `;

        }


        if (footer) {

            footer.textContent =
                "● Connected";

            footer.className =
                "text-success";

        }

    }
    else {

        if (status) {

            status.innerHTML = `
                <span class="badge bg-danger">
                    ● Offline
                </span>
            `;

        }


        if (footer) {

            footer.textContent =
                "● Offline";

            footer.className =
                "text-danger";

        }

    }

}


/* =========================================================
   CLOCK
========================================================= */

function startClock() {

    updateClock();

    setInterval(
        updateClock,
        1000
    );

}


/* =========================================================
   CLOCK UPDATE
========================================================= */

function updateClock() {

    const now =
        new Date();


    const date =
        now.toLocaleDateString(
            "en-IN",
            {

                day: "2-digit",

                month: "2-digit",

                year: "numeric"

            }
        );


    const time =
        now.toLocaleTimeString(
            "en-IN",
            {

                hour: "2-digit",

                minute: "2-digit",

                second: "2-digit",

                hour12: true

            }
        );


    const dateElement =
        document.getElementById(
            "liveDate"
        );


    const timeElement =
        document.getElementById(
            "liveTime"
        );


    if (dateElement) {

        dateElement.textContent =
            `Date: ${date}`;

    }


    if (timeElement) {

        timeElement.textContent =
            `Time: ${time}`;

    }

}


/* =========================================================
   LAST UPDATE
========================================================= */

function updateLastUpdate() {

    const now =
        new Date();


    const value =
        formatDateTime(
            now.toISOString()
        );


    const last =
        document.getElementById(
            "lastUpdate"
        );


    const footer =
        document.getElementById(
            "lastUpdateTime"
        );


    if (last) {

        last.textContent =
            `Last Update: ${value}`;

    }


    if (footer) {

        footer.textContent =
            value;

    }

}


/* =========================================================
   FULL SCREEN
========================================================= */

async function toggleFullscreen() {

    try {

        if (!document.fullscreenElement) {

            await document.documentElement
                .requestFullscreen();

        }
        else {

            await document.exitFullscreen();

        }

    }
    catch (error) {

        console.error(
            "FULLSCREEN ERROR:",
            error
        );

    }

}


/* =========================================================
   EXCEL / CSV
========================================================= */

function exportExcel() {

    const rows = [];


    rows.push([

        "Coach No.",

        "Coach Type",

        "Status",

        "Shop",

        "Line",

        "Position"

    ]);


    Object.keys(
        boardData || {}
    ).forEach(
        line => {

            const lineData =
                boardData[line];


            if (
                !lineData ||
                typeof lineData !== "object"
            ) {

                return;

            }


            Object.keys(
                lineData
            ).forEach(
                position => {

                    const coach =
                        lineData[position];


                    if (!coach)
                        return;


                    rows.push([

                        coach.coachNo || "",

                        coach.coachType || "",

                        coach.status || "",

                        getShopFromLine(
                            line
                        ),

                        line,

                        position

                    ]);

                }
            );

        }
    );


    const csv =
        rows
            .map(
                row =>
                    row
                        .map(
                            csvEscape
                        )
                        .join(",")
            )
            .join("\n");


    const blob =
        new Blob(
            [
                "\uFEFF" +
                csv
            ],
            {
                type:
                    "text/csv;charset=utf-8;"
            }
        );


    const url =
        URL.createObjectURL(
            blob
        );


    const link =
        document.createElement(
            "a"
        );


    link.href = url;


    link.download =
        `MR-COORDINATION-BOARD-${dateFileName()}.csv`;


    document.body.appendChild(
        link
    );


    link.click();


    link.remove();


    URL.revokeObjectURL(
        url
    );

}


/* =========================================================
   PRINT PAGE
========================================================= */

function openPrintPage() {

    window.open(
        "print.html",
        "_blank"
    );

}


function printBoard() {

    openPrintPage();

}


/* =========================================================
   LOCAL HISTORY
========================================================= */

async function writeLocalHistory(
    action,
    coach
) {

    try {

        await push(
            ref(
                database,
                HISTORY_PATH
            ),
            {

                action:
                    action,

                coachNo:
                    coach?.coachNo || "",

                coachType:
                    coach?.coachType || "",

                status:
                    coach?.status || "",

                shop:
                    coach?.shop ||
                    coach?.originalShop ||
                    "",

                line:
                    coach?.line ||
                    coach?.originalLine ||
                    "",

                position:
                    coach?.position ||
                    coach?.originalPosition ||
                    "",

                time:
                    new Date()
                        .toISOString(),

                user:
                    auth.currentUser?.email ||
                    "Admin"

            }
        );

    }
    catch (error) {

        console.warn(
            "HISTORY WRITE FAILED:",
            error
        );

    }


    try {

        await push(
            ref(
                database,
                AUDIT_PATH
            ),
            {

                action:
                    action,

                coachNo:
                    coach?.coachNo || "",

                line:
                    coach?.line ||
                    coach?.originalLine ||
                    "",

                position:
                    coach?.position ||
                    coach?.originalPosition ||
                    "",

                timestamp:
                    new Date()
                        .toISOString(),

                user:
                    auth.currentUser?.email ||
                    "Admin"

            }
        );

    }
    catch (error) {

        console.warn(
            "AUDIT WRITE FAILED:",
            error
        );

    }

}


/* =========================================================
   FIND DUPLICATE COACH
========================================================= */

function findCoachByNumber(
    coachNo
) {

    const target =
        clean(
            coachNo
        ).toLowerCase();


    if (!target)
        return null;


    let found = null;


    Object.keys(
        boardData || {}
    ).some(
        line => {

            const lineData =
                boardData[line];


            if (
                !lineData ||
                typeof lineData !== "object"
            ) {

                return false;

            }


            return Object.keys(
                lineData
            ).some(
                position => {

                    const coach =
                        lineData[position];


                    if (!coach)
                        return false;


                    const current =
                        clean(
                            coach.coachNo
                        ).toLowerCase();


                    if (
                        current === target
                    ) {

                        found = {

                            line,

                            position,

                            coach

                        };

                        return true;

                    }


                    return false;

                }
            );

        }
    );


    return found;

}


/* =========================================================
   GET ALL BOARD CELLS
========================================================= */

function getAllBoardCells() {

    return Array.from(
        document.querySelectorAll(
            "td[id]"
        )
    ).filter(
        isBoardCell
    );

}


/* =========================================================
   IS BOARD CELL
========================================================= */

function isBoardCell(
    cell
) {

    if (!cell)
        return false;


    if (
        cell.tagName &&
        cell.tagName.toLowerCase() !== "td"
    ) {

        return false;

    }


    const id =
        clean(
            cell.id
        );


    if (!id)
        return false;


    const excludedIds = [

        "totalCoach",

        "occupiedCoach",

        "freeCoach",

        "pulledOutList"

    ];


    if (
        excludedIds.includes(
            id
        )
    ) {

        return false;

    }


    return id.includes("_");

}


/* =========================================================
   CELL LOCATION
========================================================= */

function getCellLocation(
    cell
) {

    if (!cell)
        return null;


    const id =
        clean(
            cell.id
        );


    if (!isBoardCell(cell))
        return null;


    const index =
        id.lastIndexOf("_");


    if (index <= 0)
        return null;


    const line =
        id.substring(
            0,
            index
        );


    const position =
        id.substring(
            index + 1
        );


    if (
        !line ||
        !position
    ) {

        return null;

    }


    return {

        line,

        position

    };

}


/* =========================================================
   CELL ID
========================================================= */

function makeCellId(
    line,
    position
) {

    return `${clean(line)}_${clean(position)}`;

}


/* =========================================================
   CLEAN
========================================================= */

function clean(
    value
) {

    return String(
        value ?? ""
    ).trim();

}


/* =========================================================
   ESCAPE HTML
========================================================= */

function escapeHTML(
    value
) {

    return String(
        value ?? ""
    )
        .replace(
            /&/g,
            "&amp;"
        )
        .replace(
            /</g,
            "&lt;"
        )
        .replace(
            />/g,
            "&gt;"
        )
        .replace(
            /"/g,
            "&quot;"
        )
        .replace(
            /'/g,
            "&#039;"
        );

}


/* =========================================================
   ESCAPE ATTRIBUTE
========================================================= */

function escapeAttribute(
    value
) {

    return escapeHTML(
        value
    );

}


/* =========================================================
   CSV ESCAPE
========================================================= */

function csvEscape(
    value
) {

    const text =
        String(
            value ?? ""
        );


    if (
        text.includes(",") ||
        text.includes('"') ||
        text.includes("\n")
    ) {

        return `"${text.replace(
            /"/g,
            '""'
        )}"`;

    }


    return text;

}


/* =========================================================
   DATE FORMAT
========================================================= */

function formatDateTime(
    iso
) {

    if (!iso)
        return "--";


    const date =
        new Date(
            iso
        );


    if (
        Number.isNaN(
            date.getTime()
        )
    ) {

        return String(
            iso
        );

    }


    return date.toLocaleString(
        "en-IN",
        {

            day: "2-digit",

            month: "2-digit",

            year: "numeric",

            hour: "2-digit",

            minute: "2-digit",

            second: "2-digit",

            hour12: true

        }
    );

}


/* =========================================================
   FILE DATE
========================================================= */

function dateFileName() {

    const now =
        new Date();


    return [

        now.getFullYear(),

        String(
            now.getMonth() + 1
        ).padStart(
            2,
            "0"
        ),

        String(
            now.getDate()
        ).padStart(
            2,
            "0"
        ),

        String(
            now.getHours()
        ).padStart(
            2,
            "0"
        ),

        String(
            now.getMinutes()
        ).padStart(
            2,
            "0"
        )

    ].join("-");

}


/* =========================================================
   DEBOUNCE
========================================================= */

function debounce(
    fn,
    delay
) {

    let timer;


    return function (...args) {

        clearTimeout(
            timer
        );


        timer =
            setTimeout(
                () => {

                    fn.apply(
                        this,
                        args
                    );

                },
                delay
            );

    };

}


/* =========================================================
   MESSAGE
========================================================= */

function showMessage(
    message,
    type = "info"
) {

    document
        .querySelectorAll(
            ".board-js-alert"
        )
        .forEach(
            el => {

                el.remove();

            }
        );


    if (type === "error") {

        type = "danger";

    }


    const alert =
        document.createElement(
            "div"
        );


    alert.className =
        `alert alert-${type} board-js-alert position-fixed shadow`;


    alert.style.top = "20px";

    alert.style.left = "50%";

    alert.style.transform =
        "translateX(-50%)";

    alert.style.zIndex = "99999";

    alert.style.minWidth = "280px";

    alert.style.maxWidth = "90%";

    alert.style.textAlign = "center";


    alert.innerHTML =
        escapeHTML(
            message
        );


    document.body.appendChild(
        alert
    );


    setTimeout(
        () => {

            if (alert) {

                alert.remove();

            }

        },
        3500
    );

}


/* =========================================================
   KEYBOARD SHORTCUTS
========================================================= */

document.addEventListener(
    "keydown",
    event => {

        /*
           ESC
        */

        if (
            event.key === "Escape"
        ) {

            returnMode = false;

            selectedPulledOutKey = "";

            selectedPulledOutCoach = null;

            selectedLine = "";

            selectedPosition = "";

            editingMode = false;

            dragSource = null;

            removeEmptyCellHighlight();

            updateEditButtons();

        }


        /*
           CTRL + R
        */

        if (
            event.ctrlKey &&
            event.key.toLowerCase() === "r"
        ) {

            event.preventDefault();

            loadBoardOnce();

            loadPulledOutOnce();

        }

    }
);


/* =========================================
   COACH TYPE LIVE SEARCH
   BOARD V15.6
   IPHONE + DESKTOP
========================================= */

function initializeCoachTypeSearch() {

    const searchInput =
        document.getElementById("coachTypeSearch");

    const results =
        document.getElementById("coachTypeResults");

    const select =
        document.getElementById("modalCoachType");

    if (!searchInput || !results || !select) {
        console.warn("Coach Type Search fields missing.");
        return;
    }

    if (searchInput.dataset.searchReady === "true") return;

    searchInput.dataset.searchReady = "true";

    function renderResults() {

        const query =
            searchInput.value.trim().toUpperCase();

        results.innerHTML = "";

        const types = Array.from(select.options)
            .map(option => option.value)
            .filter(value => value !== "");

        const matches = query
            ? types.filter(type =>
                type.toUpperCase().startsWith(query)
            )
            : types;

        if (!matches.length) {
            const empty = document.createElement("div");
            empty.className = "list-group-item text-danger";
            empty.textContent = "No Coach Type Found";
            results.appendChild(empty);
            return;
        }

        matches.slice(0, 20).forEach(type => {

            const button = document.createElement("button");

            button.type = "button";
            button.className =
                "list-group-item list-group-item-action";

            button.textContent = type;

            button.addEventListener("pointerdown", event => {
                event.preventDefault();
            });

            button.addEventListener("click", () => {

                select.value = type;

                select.dispatchEvent(
                    new Event("change", { bubbles: true })
                );

                searchInput.value = type;
                results.innerHTML = "";

                searchInput.focus();
            });

            results.appendChild(button);

        });
    }

    searchInput.addEventListener("input", renderResults);

    searchInput.addEventListener("focus", renderResults);

    select.addEventListener("change", () => {
        searchInput.value = select.value;
    });

    const modal = document.getElementById("coachModal");

    if (modal) {
        modal.addEventListener("shown.bs.modal", () => {
            searchInput.value = select.value || "";
            results.innerHTML = "";
        });
    }

    console.log("COACH TYPE LIVE SEARCH READY");

}




function openBoardDestinationPicker(source) {
    const coach = boardData?.[source.line]?.[source.position];
    if (!coach) return;

    document.getElementById("boardDestinationPicker")?.remove();

    const locations = getAllBoardCells()
        .map(cell => getCellLocation(cell))
        .filter(Boolean);

    const lines = [...new Set(
        locations.map(item => item.line)
    )].sort();

    const overlay = document.createElement("div");
    overlay.id = "boardDestinationPicker";
    overlay.style.cssText =
        "position:fixed;inset:0;background:rgba(0,0,0,.58);z-index:100000;display:flex;align-items:center;justify-content:center;padding:16px;";

    const panel = document.createElement("div");
    panel.style.cssText =
        "width:min(440px,100%);background:white;border-radius:14px;padding:20px;color:#172033;";

    const heading = document.createElement("h3");
    heading.textContent = "CHANGE COACH SHOP / POSITION";

    const info = document.createElement("p");
    info.textContent =
        `Coach ${coach.coachNo || ""} — Current: ${source.line} / ${source.position}`;

    const makeSelect = () => {
        const select = document.createElement("select");
        select.style.cssText =
            "width:100%;padding:12px;margin:8px 0;border:1px solid #ccc;border-radius:8px;font-size:16px;";
        return select;
    };

    const lineSelect = makeSelect();
    lines.forEach(line => {
        const option = document.createElement("option");
        option.value = line;
        option.textContent = line;
        lineSelect.appendChild(option);
    });

    const positionSelect = makeSelect();

    function refreshPositions() {
        positionSelect.replaceChildren();

        locations
            .filter(item => item.line === lineSelect.value)
            .sort((a, b) =>
                a.position.localeCompare(
                    b.position,
                    undefined,
                    { numeric: true }
                )
            )
            .forEach(item => {
                const option = document.createElement("option");
                option.value = item.position;
                option.textContent = item.position;
                positionSelect.appendChild(option);
            });
    }

    lineSelect.addEventListener("change", refreshPositions);
    refreshPositions();

    const cancel = document.createElement("button");
    cancel.textContent = "CANCEL";

    const confirm = document.createElement("button");
    confirm.textContent = "CONFIRM MOVE";

    cancel.style.cssText =
        "width:48%;padding:13px;margin-top:15px;";

    confirm.style.cssText =
        "width:48%;padding:13px;margin-top:15px;background:#16734a;color:white;border:0;";

    const close = () => {
        overlay.remove();
        clearClickMoveSelection();
    };

    cancel.onclick = close;

    overlay.addEventListener("click", event => {
        if (event.target === overlay) close();
    });

    confirm.onclick = async () => {
        const target = {
            line: lineSelect.value,
            position: positionSelect.value
        };

        if (!target.line || !target.position) {
            alert("Select destination Shop and Position");
            return;
        }

        if (
            target.line === source.line &&
            target.position === source.position
        ) {
            alert("Select a different position");
            return;
        }

        confirm.disabled = true;
        confirm.textContent = "MOVING...";

        try {
            await moveCoachFromDrag(source, target);
            close();
        } catch (error) {
            console.error(error);
            alert("Coach movement failed");
            confirm.disabled = false;
            confirm.textContent = "CONFIRM MOVE";
        }
    };

    panel.append(
        heading,
        info,
        document.createTextNode("SELECT SHOP / LINE"),
        lineSelect,
        document.createTextNode("SELECT LINE POSITION"),

function openBoardDestinationPicker(source) {

    if (!requireAdmin()) return;

    const coach = boardData?.[source.line]?.[source.position];

    if (!coach) {
        showMessage("Coach not found!", "danger");
        return;
    }

    document.getElementById("boardDestinationPicker")?.remove();

    const locations = getAllBoardCells()
        .map(cell => getCellLocation(cell))
        .filter(Boolean);

    const lines = [...new Set(
        locations.map(item => item.line)
    )].sort((a, b) =>
        a.localeCompare(b, undefined, { numeric: true })
    );

    if (!lines.length) {
        showMessage("Board locations not found!", "danger");
        return;
    }

    const overlay = document.createElement("div");
    overlay.id = "boardDestinationPicker";

    overlay.style.cssText = `
        position:fixed;
        inset:0;
        z-index:100001;
        background:rgba(0,0,0,.65);
        display:flex;
        align-items:center;
        justify-content:center;
        padding:15px;
    `;

    const panel = document.createElement("div");

    panel.style.cssText = `
        width:100%;
        max-width:420px;
        background:white;
        padding:22px;
        border-radius:15px;
        color:#172033;
        box-shadow:0 10px 35px rgba(0,0,0,.3);
    `;

    const heading = document.createElement("h3");
    heading.textContent = "CHANGE COACH SHOP / POSITION";

    const info = document.createElement("p");
    info.textContent =
        `Coach ${coach.coachNo} | Current: ${source.line} / ${source.position}`;

    info.style.cssText = `
        font-size:13px;
        margin-bottom:20px;
        color:#555;
    `;

    function makeSelect() {

        const select = document.createElement("select");

        select.style.cssText = `
            width:100%;
            padding:13px;
            margin:9px 0 17px;
            border:1px solid #ccc;
            border-radius:8px;
            font-size:15px;
            background:white;
        `;

        return select;
    }

    const lineSelect = makeSelect();
    const positionSelect = makeSelect();

    lines.forEach(line => {

        const option = document.createElement("option");

        option.value = line;
        option.textContent = line;

        lineSelect.appendChild(option);

    });

    function refreshPositions() {

        positionSelect.replaceChildren();

        locations
            .filter(item => item.line === lineSelect.value)
            .sort((a, b) =>
                a.position.localeCompare(
                    b.position,
                    undefined,
                    { numeric:true }
                )
            )
            .forEach(item => {

                const option = document.createElement("option");

                option.value = item.position;
                option.textContent = item.position;

                positionSelect.appendChild(option);

            });
    }

    lineSelect.addEventListener("change", refreshPositions);

    refreshPositions();

    const shopLabel = document.createElement("div");
    shopLabel.textContent = "SELECT SHOP / LINE";
    shopLabel.style.fontWeight = "bold";

    const positionLabel = document.createElement("div");
    positionLabel.textContent = "SELECT LINE POSITION";
    positionLabel.style.fontWeight = "bold";

    const buttonRow = document.createElement("div");

    buttonRow.style.cssText = `
        display:flex;
        gap:10px;
        margin-top:15px;
    `;

    const cancel = document.createElement("button");
    cancel.textContent = "CANCEL";

    const confirm = document.createElement("button");
    confirm.textContent = "CONFIRM MOVE";

    cancel.style.cssText = `
        flex:1;
        padding:14px;
        border:0;
        border-radius:8px;
        background:#64748b;
        color:white;
        font-weight:bold;
    `;

    confirm.style.cssText = `
        flex:1;
        padding:14px;
        border:0;
        border-radius:8px;
        background:#16834b;
        color:white;
        font-weight:bold;
    `;

    function closePopup() {
        overlay.remove();
        clearClickMoveSelection();
    }

    cancel.onclick = closePopup;

    overlay.addEventListener("click", event => {

        if (event.target === overlay) {
            closePopup();
        }

    });

    confirm.onclick = async function() {

        const target = {
            line: lineSelect.value,
            position: positionSelect.value
        };

        if (!target.line || !target.position) {
            showMessage("Please select destination!", "warning");
            return;
        }

        if (
            target.line === source.line &&
            target.position === source.position
        ) {
            showMessage("Select a different position!", "warning");
            return;
        }

        confirm.disabled = true;
        cancel.disabled = true;
        confirm.textContent = "MOVING...";

        try {

            const moved = await moveCoachFromDrag(source, target);

            if (moved === true) {

                closePopup();

            } else {

                confirm.disabled = false;
                cancel.disabled = false;
                confirm.textContent = "CONFIRM MOVE";

            }

        } catch (error) {

            console.error("COACH MOVE ERROR:", error);

            showMessage(
                error.message || "Coach movement failed!",
                "danger"
            );

            confirm.disabled = false;
            cancel.disabled = false;
            confirm.textContent = "CONFIRM MOVE";

        }
    };

    buttonRow.append(cancel, confirm);

    panel.append(
        heading,
        info,
        shopLabel,
        lineSelect,
        positionLabel,
        positionSelect,
        buttonRow
    );

    overlay.appendChild(panel);
    document.body.appendChild(overlay);
}


/* =========================================================
   GLOBAL DEBUG
========================================================= */

window.MRBoard = {

    getBoard:
        () =>
            boardData,

    getPulledOut:
        () =>
            pulledOutData,

    refresh:
        () => {

            loadBoardOnce();

            loadPulledOutOnce();

        },

    returnMode:
        () =>
            returnMode,

    returnTarget:
        () => ({

            line:
                selectedLine,

            position:
                selectedPosition

        }),

    capacity:
        TOTAL_CAPACITY,

    version:
        BOARD_VERSION

};



/* =========================================================
   READY LOG
========================================================= */

console.log(
    "========================================"
);

console.log(
    "MR CO-ORDINATION BOARD"
);

console.log(
    "BOARD.JS VERSION 15.6 FINAL"
);

console.log(
    "========================================"
);

console.log(
    "REALTIME BOARD       : READY"
);

console.log(
    "SAVE                 : READY"
);

console.log(
    "UPDATE               : READY"
);

console.log(
    "DELETE               : READY"
);

console.log(
    "PULL OUT             : READY"
);

console.log(
    "PULLED OUT LIST      : READY"
);

console.log(
    "RETURN ANY CELL      : READY"
);

console.log(
    "TOTAL CAPACITY       : 145"
);

console.log(
    "COUNTERS             : READY"
);

console.log(
    "DUPLICATE PROTECTION : READY"
);

console.log(
    "SEARCH               : READY"
);

console.log(
    "DRAG / DROP          : READY"
);

console.log(
    "MOBILE LONG PRESS    : READY"
);

console.log(
    "KEYBOARD ENTRY       : READY"
);

console.log(
    "STATUS OPTIONAL      : READY"
);

console.log(
    "EXCEL                : READY"
);

console.log(
    "PDF / PRINT          : READY"
);

console.log(
    "FULL SCREEN          : READY"
);

console.log(
    "DATABASE STATUS      : READY"
);

console.log(
    "========================================"
);
