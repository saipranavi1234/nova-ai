let mode = "general";
let isRecording = false;
let recognition = null;
const input = document.getElementById("input");
const chatBox = document.getElementById("chat-box");
const BASE = "http://127.0.0.1:5001";

// ─── Timestamp ────────────────────────────────────────────────────

function getTime() {
    return new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
}

// ─── Confidence Bar ───────────────────────────────────────────────

function getConfidenceColor(score) {
    if (score >= 70) return "#22c55e";
    if (score >= 40) return "#f59e0b";
    return "#ef4444";
}

function getConfidenceLabel(score) {
    if (score >= 75) return "High Clarity";
    if (score >= 50) return "Moderate Clarity";
    if (score >= 30) return "Low Clarity";
    return "Very Uncertain";
}

function buildConfidenceBar(score) {
    if (!score) return "";
    const color = getConfidenceColor(score);
    const label = getConfidenceLabel(score);
    return `
        <div class="confidence-block">
            <div class="confidence-header">
                <span class="confidence-label">NOVA Confidence</span>
                <span class="confidence-score" style="color:${color}">${score}% — ${label}</span>
            </div>
            <div class="confidence-track">
                <div class="confidence-fill" style="width:${score}%; background:${color};"></div>
            </div>
        </div>
    `;
}

// ─── Voice Input ──────────────────────────────────────────────────

function toggleVoice() {
    if (!('webkitSpeechRecognition' in window) && !('SpeechRecognition' in window)) {
        alert("Voice input not supported in this browser. Use Chrome.");
        return;
    }

    const micBtn = document.getElementById("mic-btn");

    if (isRecording) {
        recognition.stop();
        isRecording = false;
        micBtn.classList.remove("recording");
        micBtn.innerText = "🎤";
        return;
    }

    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    recognition = new SpeechRecognition();
    recognition.lang = "en-IN";
    recognition.continuous = false;
    recognition.interimResults = false;

    recognition.onstart = () => {
        isRecording = true;
        micBtn.classList.add("recording");
        micBtn.innerText = "⏹";
        input.placeholder = "Listening...";
    };

    recognition.onresult = (event) => {
        const transcript = event.results[0][0].transcript;
        input.value = transcript;
        isRecording = false;
        micBtn.classList.remove("recording");
        micBtn.innerText = "🎤";
        input.placeholder = "Ask NOVA anything...";
        send();
    };

    recognition.onerror = () => {
        isRecording = false;
        micBtn.classList.remove("recording");
        micBtn.innerText = "🎤";
        input.placeholder = "Ask NOVA anything...";
    };

    recognition.onend = () => {
        isRecording = false;
        micBtn.classList.remove("recording");
        micBtn.innerText = "🎤";
        input.placeholder = "Ask NOVA anything...";
    };

    recognition.start();
}

// ─── Mode ─────────────────────────────────────────────────────────

function setMode(m, btn) {
    mode = m;
    document.querySelectorAll(".mode-btn").forEach(b => b.classList.remove("active"));
    if (btn) btn.classList.add("active");
    const labels = { general: "General Mode", coding: "Coding Mode", study: "Study Mode", startup: "Startup Mode" };
    document.getElementById("mode-label").textContent = labels[m];
}

// ─── Suggest ──────────────────────────────────────────────────────

function suggest(text) {
    input.value = text;
    send();
}

// ─── Welcome ──────────────────────────────────────────────────────

function clearWelcome() {
    const welcome = document.querySelector(".welcome");
    if (welcome) welcome.remove();
}

// ─── Clear Chat ───────────────────────────────────────────────────

async function clearChat() {
    await fetch(`${BASE}/clear`, { method: "POST" });
    chatBox.innerHTML = `
        <div class="welcome">
            <div class="welcome-icon">N</div>
            <h2>NOVA AI</h2>
            <p>Your personal decision coach. Ask me anything or describe a decision you're facing.</p>
            <div class="suggestions">
                <button class="suggestion-btn" onclick="suggest('Should I learn AI or web dev first?')">Should I learn AI or web dev first?</button>
                <button class="suggestion-btn" onclick="suggest('Give me a Python roadmap')">Give me a Python roadmap</button>
                <button class="suggestion-btn" onclick="suggest('Should I take this internship?')">Should I take this internship?</button>
            </div>
        </div>`;
}

// ─── Decision History ─────────────────────────────────────────────

async function loadHistory() {
    try {
        const res = await fetch(`${BASE}/history`);
        const decisions = await res.json();
        const container = document.getElementById("decision-history");

        if (decisions.length === 0) {
            container.innerHTML = `<p class="no-history">No decisions yet.</p>`;
            return;
        }

        container.innerHTML = decisions.map(d => `
            <div class="history-item" onclick="viewDecision(${d.id}, '${escapeAttr(d.question)}', '${escapeAttr(d.response)}', ${d.confidence || 0})">
                <div class="history-item-text">${d.question}</div>
                <button class="history-delete-btn" onclick="deleteDecision(event, ${d.id})">✕</button>
            </div>
        `).join("");

    } catch (err) {
        console.error("History load failed:", err);
    }
}

function escapeAttr(str) {
    return str.replace(/'/g, "\\'").replace(/\n/g, "\\n");
}

function viewDecision(id, question, response, confidence) {
    const panel = document.getElementById("history-panel");
    const content = document.getElementById("history-panel-content");
    content.innerHTML = `
        <div style="font-size:12px;color:#4cc9f0;margin-bottom:10px;">${question}</div>
        ${buildConfidenceBar(confidence)}
        <div style="margin-top:12px;">${response.replace(/\\n/g, "\n")}</div>
    `;
    panel.classList.remove("hidden");
}

function closeHistoryPanel() {
    document.getElementById("history-panel").classList.add("hidden");
}

async function deleteDecision(event, id) {
    event.stopPropagation();
    await fetch(`${BASE}/history/delete/${id}`, { method: "DELETE" });
    loadHistory();
}

async function clearHistory() {
    const decisions = await fetch(`${BASE}/history`).then(r => r.json());
    await Promise.all(decisions.map(d => fetch(`${BASE}/history/delete/${d.id}`, { method: "DELETE" })));
    loadHistory();
}

// ─── Retry ────────────────────────────────────────────────────────

function retry(btn) {
    const lastUser = [...document.querySelectorAll(".msg-user")].pop();
    if (lastUser) {
        input.value = lastUser.querySelector(".msg-text").innerText;
        btn.closest(".msg-error").remove();
        send();
    }
}

// ─── PDF Export ───────────────────────────────────────────────────

function exportDecision(btn) {
    const card = btn.closest(".msg-decision");
    const content = card.querySelector(".msg-content").innerText;
    const scoreEl = card.querySelector(".confidence-score");
    const scoreText = scoreEl ? scoreEl.innerText : "";

    const win = window.open("", "_blank");
    win.document.write(`
        <!DOCTYPE html>
        <html>
        <head>
            <title>NOVA Decision Report</title>
            <style>
                body { font-family: Arial, sans-serif; background: #fff; color: #111; padding: 48px; max-width: 700px; margin: 0 auto; line-height: 1.8; }
                .header { display: flex; align-items: center; justify-content: space-between; border-bottom: 2px solid #4cc9f0; padding-bottom: 16px; margin-bottom: 32px; }
                .header h1 { font-size: 22px; font-weight: 600; letter-spacing: 2px; color: #111; margin: 0; }
                .header span { font-size: 12px; color: #888; display: block; margin-top: 4px; }
                .badge { background: #e8f8fd; color: #0a7fa8; font-size: 10px; font-weight: 600; letter-spacing: 1.5px; padding: 4px 10px; border-radius: 4px; text-transform: uppercase; }
                .confidence { margin-bottom: 24px; padding: 12px 16px; background: #f8f8f8; border-radius: 8px; font-size: 13px; color: #444; }
                .content { font-size: 15px; white-space: pre-wrap; color: #222; }
                .footer { margin-top: 48px; padding-top: 16px; border-top: 1px solid #eee; font-size: 11px; color: #aaa; text-align: center; }
            </style>
        </head>
        <body>
            <div class="header">
                <div><h1>NOVA AI</h1><span>Decision Analysis Report</span></div>
                <div class="badge">Decision Coach</div>
            </div>
            ${scoreText ? `<div class="confidence">NOVA Confidence: ${scoreText}</div>` : ""}
            <div class="content">${content}</div>
            <div class="footer">Generated by NOVA AI · ${new Date().toLocaleDateString('en-IN', { year: 'numeric', month: 'long', day: 'numeric' })}</div>
        </body>
        </html>
    `);
    win.document.close();
    win.print();
}

// ─── Send ─────────────────────────────────────────────────────────

async function send() {
    const message = input.value.trim();
    if (!message) return;

    clearWelcome();

    const userDiv = document.createElement("div");
    userDiv.className = "msg-user";
    userDiv.innerHTML = `<div class="msg-text">${message}</div><div class="msg-time">${getTime()}</div>`;
    chatBox.appendChild(userDiv);
    input.value = "";
    chatBox.scrollTop = chatBox.scrollHeight;

    const typing = document.createElement("div");
    typing.className = "typing";
    typing.id = "typing";
    typing.innerHTML = `<span></span><span></span><span></span>`;
    chatBox.appendChild(typing);
    chatBox.scrollTop = chatBox.scrollHeight;

    try {
        const res = await fetch(`${BASE}/ask`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ message, mode })
        });

        const data = await res.json();
        document.getElementById("typing")?.remove();

        if (data.type === "decision") {
            const div = document.createElement("div");
            div.className = "msg-decision";
            div.innerHTML = `
                <div class="msg-label">⚡ Decision Analysis</div>
                <div class="msg-content">${data.response}</div>
                ${buildConfidenceBar(data.confidence)}
                <div class="msg-footer">
                    <span class="msg-time">${getTime()}</span>
                    <button class="export-btn" onclick="exportDecision(this)">↓ Download PDF</button>
                </div>
            `;
            chatBox.appendChild(div);
            loadHistory();

        } else if (data.type === "error" || data.response.includes("timed out") || data.response.includes("offline")) {
            const div = document.createElement("div");
            div.className = "msg-error";
            div.innerHTML = `
                <div class="msg-error-text">⚠ ${data.response}</div>
                <button class="retry-btn" onclick="retry(this)">↺ Retry</button>
                <div class="msg-time">${getTime()}</div>
            `;
            chatBox.appendChild(div);

        } else {
            const div = document.createElement("div");
            div.className = "msg-bot";
            div.innerHTML = `<div class="msg-text">${data.response}</div><div class="msg-time">${getTime()}</div>`;
            chatBox.appendChild(div);
        }

    } catch (err) {
        document.getElementById("typing")?.remove();
        const div = document.createElement("div");
        div.className = "msg-error";
        div.innerHTML = `
            <div class="msg-error-text">⚠ Could not reach NOVA. Is Flask running?</div>
            <button class="retry-btn" onclick="retry(this)">↺ Retry</button>
            <div class="msg-time">${getTime()}</div>
        `;
        chatBox.appendChild(div);
    }

    chatBox.scrollTop = chatBox.scrollHeight;
}

// ─── Init ─────────────────────────────────────────────────────────

window.addEventListener("load", () => {
    loadHistory();
    setTimeout(() => {
        const welcome = document.querySelector(".welcome");
        if (welcome) {
            const intro = document.createElement("div");
            intro.className = "msg-bot nova-intro";
            intro.innerHTML = `
                <div class="msg-text">Hey — I'm NOVA. Ask me anything or drop a decision you're stuck on. I'll break it down for you.</div>
                <div class="msg-time">${getTime()}</div>
            `;
            chatBox.appendChild(intro);
            chatBox.scrollTop = chatBox.scrollHeight;
        }
    }, 600);
});