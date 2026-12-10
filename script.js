
const connectBtn = document.getElementById("connectBtn");

const connectionDot = document.getElementById("connectionDot");
const connectionText = document.getElementById("connectionText");

const openBtn = document.getElementById("openBtn");
const closeBtn = document.getElementById("closeBtn");
const stopBtn = document.getElementById("stopBtn");

const waterPercent = document.getElementById("waterPercent");
const waterProgress = document.getElementById("waterProgress");
const sensorValue = document.getElementById("sensorValue");
const waterStatus = document.getElementById("waterStatus");

const barrierStatus = document.getElementById("barrierStatus");
const barrierDescription = document.getElementById("barrierDescription");
const barrierDot = document.getElementById("barrierDot");
const indicatorText = document.getElementById("indicatorText");

const alertBanner = document.getElementById("alertBanner");
const alertTitle = document.getElementById("alertTitle");
const alertMessage = document.getElementById("alertMessage");

const commandMessage = document.getElementById("commandMessage");
const lastUpdate = document.getElementById("lastUpdate");

const historyTableBody = document.getElementById("historyTableBody");
const clearHistoryBtn = document.getElementById("clearHistoryBtn");

// ======================================
// WATER SENSOR CALIBRATION
// ======================================

const DRY_THRESHOLD = 400;
const WARNING_THRESHOLD = 401;
const FLOOD_THRESHOLD = 501;
const MAX_WATER_READING = 700;

const BAUD_RATE = 9600;

const HISTORY_KEY = "floodguard_water_history";
const MAX_HISTORY = 500;

// ======================================
// SERIAL CONNECTION VARIABLES
// ======================================

let port = null;
let reader = null;
let keepReading = false;

let lastRecordedStatus = null;
let currentWaterStatus = "NORMAL";

// ======================================
// LOAD SAVED WATER HISTORY
// ======================================

let waterHistory = [];

try {

    waterHistory = JSON.parse(
        localStorage.getItem(HISTORY_KEY)
    ) || [];

    if (waterHistory.length > 0) {
        lastRecordedStatus = waterHistory[0].status;
    }

} catch (error) {

    console.error("History loading error:", error);
    waterHistory = [];

}

displayHistory();

// ======================================
// ENABLE / DISABLE CONTROL BUTTONS
// ======================================

function setControlsEnabled(enabled) {

    openBtn.disabled = !enabled;
    closeBtn.disabled = !enabled;
    stopBtn.disabled = !enabled;

}

// Initially disabled
setControlsEnabled(false);

// ======================================
// CONNECT ARDUINO
// ======================================

connectBtn.addEventListener("click", async () => {

    try {

        if (!("serial" in navigator)) {

            alert(
                "Web Serial is not supported. Please use Google Chrome or Microsoft Edge."
            );

            return;

        }

        if (port) {

            await disconnectArduino();
            return;

        }

        port = await navigator.serial.requestPort();

        await port.open({
            baudRate: BAUD_RATE
        });

        // CONNECTION STATUS
        connectionDot.style.background = "#22c55e";
        connectionText.textContent = "Connected";

        connectBtn.textContent = "Disconnect";

        // ENABLE CONTROLS
        setControlsEnabled(true);

        commandMessage.textContent =
            "Arduino connected. Barrier controls are ready.";

        keepReading = true;

        readArduino();

    } catch (error) {

        console.error("Connection error:", error);

        connectionDot.style.background = "#ef4444";
        connectionText.textContent = "Disconnected";

        connectBtn.textContent = "Connect Arduino";

        port = null;

        setControlsEnabled(false);

        commandMessage.textContent =
            "Unable to connect to Arduino.";

        alert("Unable to connect to Arduino.");

    }

});

// ======================================
// DISCONNECT ARDUINO
// ======================================

async function disconnectArduino() {

    keepReading = false;

    try {

        if (reader) {
            await reader.cancel();
        }

    } catch (error) {

        console.error("Reader disconnect error:", error);

    }

    try {

        if (port) {
            await port.close();
        }

    } catch (error) {

        console.error("Port disconnect error:", error);

    }

    reader = null;
    port = null;

    connectionDot.style.background = "#ef4444";
    connectionText.textContent = "Disconnected";

    connectBtn.textContent = "Connect Arduino";

    // DISABLE CONTROLS
    setControlsEnabled(false);

    commandMessage.textContent =
        "Arduino disconnected. Connect to enable controls.";

}

// ======================================
// READ ARDUINO SERIAL DATA
// ======================================

async function readArduino() {

    const decoder = new TextDecoder();

    let buffer = "";

    while (port && port.readable && keepReading) {

        reader = port.readable.getReader();

        try {

            while (keepReading) {

                const { value, done } = await reader.read();

                if (done) {
                    break;
                }

                if (value) {

                    buffer += decoder.decode(value, {
                        stream: true
                    });

                    const lines = buffer.split("\n");

                    buffer = lines.pop();

                    for (const line of lines) {

                        processArduinoData(line.trim());

                    }

                }

            }

        } catch (error) {

            if (keepReading) {

                console.error(
                    "Serial reading error:",
                    error
                );

            }

        } finally {

            reader.releaseLock();
            reader = null;

        }

    }

}

// ======================================
// PROCESS ARDUINO DATA
// ======================================

function processArduinoData(data) {

    if (data.startsWith("WATER:")) {

        const rawValue = parseInt(
            data.substring(6),
            10
        );

        if (
            !Number.isNaN(rawValue) &&
            rawValue >= 0 &&
            rawValue <= 1023
        ) {

            updateWaterLevel(rawValue);

        }

    }

    else if (data.startsWith("BARRIER:")) {

        const state = data.substring(8).trim();

        updateBarrierStatus(state);

    }

    else if (data.startsWith("COMMAND:")) {

        commandMessage.textContent =
            "Arduino response: " + data.substring(8);

    }

}

// ======================================
// DETERMINE WATER STATUS
// ======================================

function getWaterStatus(rawValue) {

    if (rawValue >= FLOOD_THRESHOLD) {

        return "HIGH WATER";

    }

    if (rawValue >= WARNING_THRESHOLD) {

        return "WARNING";

    }

    return "NORMAL";

}

// ======================================
// UPDATE WATER LEVEL
// ======================================

function updateWaterLevel(rawValue) {

    const status = getWaterStatus(rawValue);

    let percentage = 0;

    // NORMAL: 0-400 = 0-5%
    if (rawValue <= DRY_THRESHOLD) {

        percentage = Math.round(
            (rawValue / DRY_THRESHOLD) * 5
        );

        percentage = Math.max(
            0,
            Math.min(5, percentage)
        );

    }

    // WARNING AND HIGH WATER: 401-700 = 6-100%
    else {

        percentage = Math.round(
            6 + (
                (rawValue - WARNING_THRESHOLD) /
                (MAX_WATER_READING - WARNING_THRESHOLD)
            ) * 94
        );

        percentage = Math.max(
            6,
            Math.min(100, percentage)
        );

    }

    currentWaterStatus = status;

    // UPDATE PERCENTAGE
    waterPercent.textContent = percentage + "%";

    // UPDATE PROGRESS BAR
    waterProgress.style.width = percentage + "%";

    // UPDATE SENSOR READING
    sensorValue.textContent = rawValue;

    // UPDATE WATER STATUS
    waterStatus.textContent = status;

    updateWaterAppearance(status);

    updateAlert(status);

    recordWaterHistory(rawValue, status);

    lastUpdate.textContent =
        "Last update: " +
        new Date().toLocaleTimeString();

}

// ======================================
// WATER DISPLAY COLORS
// ======================================

function updateWaterAppearance(status) {

    if (status === "HIGH WATER") {

        waterStatus.style.color = "#ef4444";
        waterProgress.style.background = "#ef4444";

    }

    else if (status === "WARNING") {

        waterStatus.style.color = "#f59e0b";
        waterProgress.style.background = "#f59e0b";

    }

    else {

        waterStatus.style.color = "#22c55e";
        waterProgress.style.background = "#22c55e";

    }

}

// ======================================
// ALERT DISPLAY
// ======================================

function updateAlert(status) {

    alertBanner.style.display = "block";

    if (status === "HIGH WATER") {

        alertBanner.style.background =
            "rgba(239,68,68,0.15)";

        alertTitle.textContent =
            "HIGH WATER ALERT";

        alertMessage.textContent =
            "High water detected. The flood barrier should close automatically.";

    }

    else if (status === "WARNING") {

        alertBanner.style.background =
            "rgba(245,158,11,0.15)";

        alertTitle.textContent =
            "WATER LEVEL WARNING";

        alertMessage.textContent =
            "Water level is above normal. Monitor the water level carefully.";

    }

    else {

        alertBanner.style.background =
            "rgba(34,197,94,0.12)";

        alertTitle.textContent =
            "NORMAL WATER LEVEL";

        alertMessage.textContent =
            "Water level is normal. No flood warning detected.";

    }

}

// ======================================
// BARRIER STATUS
// ======================================

function updateBarrierStatus(state) {

    if (state === "CLOSED") {

        barrierStatus.textContent = "CLOSED";

        barrierDescription.textContent =
            "Flood barrier is closed.";

        indicatorText.textContent =
            "Barrier Closed";

        barrierDot.style.background = "#ef4444";

    }

    else if (state === "OPEN") {

        barrierStatus.textContent = "OPEN";

        barrierDescription.textContent =
            "Flood barrier is open.";

        indicatorText.textContent =
            "Barrier Open";

        barrierDot.style.background = "#22c55e";

    }

}

// ======================================
// RECORD HISTORY ONLY WHEN STATUS CHANGES
// ======================================

function recordWaterHistory(rawValue, status) {

    if (status === lastRecordedStatus) {
        return;
    }

    const record = {

        reading: rawValue,

        status: status,

        time: new Date().toLocaleString()

    };

    waterHistory.unshift(record);

    if (waterHistory.length > MAX_HISTORY) {

        waterHistory = waterHistory.slice(
            0,
            MAX_HISTORY
        );

    }

    lastRecordedStatus = status;

    try {

        localStorage.setItem(
            HISTORY_KEY,
            JSON.stringify(waterHistory)
        );

    } catch (error) {

        console.error("Unable to save history:", error);

    }

    displayHistory();

}

// ======================================
// DISPLAY WATER HISTORY
// ======================================

function displayHistory() {

    if (!historyTableBody) {
        return;
    }

    historyTableBody.innerHTML = "";

    if (waterHistory.length === 0) {

        const row = document.createElement("tr");

        const cell = document.createElement("td");

        cell.colSpan = 3;

        cell.className = "empty-history";

        cell.textContent =
            "No water history available yet.";

        row.appendChild(cell);

        historyTableBody.appendChild(row);

        return;

    }

    waterHistory.forEach(record => {

        const row = document.createElement("tr");

        const timeCell = document.createElement("td");
        const readingCell = document.createElement("td");
        const statusCell = document.createElement("td");

        timeCell.textContent = record.time || "--";

        readingCell.textContent =
            record.reading ?? "--";

        statusCell.textContent =
            record.status || "--";

        if (record.status === "NORMAL") {

            statusCell.classList.add("history-normal");

        }

        else if (record.status === "WARNING") {

            statusCell.classList.add("history-warning");

        }

        else if (record.status === "HIGH WATER") {

            statusCell.classList.add("history-flood");

        }

        row.appendChild(timeCell);
        row.appendChild(readingCell);
        row.appendChild(statusCell);

        historyTableBody.appendChild(row);

    });

}

// ======================================
// CLEAR WATER HISTORY
// ======================================

if (clearHistoryBtn) {

    clearHistoryBtn.addEventListener("click", () => {

        if (
            confirm(
                "Are you sure you want to clear water history?"
            )
        ) {

            waterHistory = [];

            lastRecordedStatus = null;

            localStorage.removeItem(HISTORY_KEY);

            displayHistory();

        }

    });

}

// ======================================
// SEND COMMAND TO ARDUINO
// ======================================

async function sendCommand(command) {

    if (!port || !port.writable) {

        alert("Connect Arduino first.");

        return;

    }

    let writer = null;

    try {

        writer = port.writable.getWriter();

        await writer.write(
            new TextEncoder().encode(command + "\n")
        );

        commandMessage.textContent =
            command + " command sent successfully.";

    } catch (error) {

        console.error("Command error:", error);

        commandMessage.textContent =
            "Failed to send command.";

    } finally {

        if (writer) {
            writer.releaseLock();
        }

    }

}

// ======================================
// OPEN BUTTON
// ======================================

openBtn.addEventListener("click", () => {

    sendCommand("OPEN");

});

// ======================================
// CLOSE BUTTON
// ======================================

closeBtn.addEventListener("click", () => {

    sendCommand("CLOSE");

});

// ======================================
// STOP BUTTON
// ======================================

stopBtn.addEventListener("click", () => {

    sendCommand("STOP");

});

// ======================================
// HANDLE USB DISCONNECTION
// ======================================

if ("serial" in navigator) {

    navigator.serial.addEventListener(
        "disconnect",
        async (event) => {

            if (port && event.target === port) {

                keepReading = false;

                port = null;
                reader = null;

                connectionDot.style.background = "#ef4444";
                connectionText.textContent = "Disconnected";

                connectBtn.textContent = "Connect Arduino";

                setControlsEnabled(false);

                commandMessage.textContent =
                    "Arduino USB connection lost.";

            }

        }
    );

}
