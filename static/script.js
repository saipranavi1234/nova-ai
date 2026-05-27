async function send() {
    let msg = document.getElementById("msg").value;
    let cat = document.getElementById("category").value;

    addMsg("You: " + msg);

    let res = await fetch("/ask", {
        method: "POST",
        headers: {"Content-Type": "application/json"},
        body: JSON.stringify({message: msg, category: cat})
    });

    let data = await res.json();

    addMsg("AI: " + data.response);
    addMsg("Confidence: " + data.confidence + "%");
    loadHistory();
}

function addMsg(text) {
    let div = document.createElement("div");
    div.className = "msg";
    div.innerText = text;
    document.getElementById("chatBox").appendChild(div);
}

async function loadHistory() {
    let res = await fetch("/history");
    let data = await res.json();

    let h = document.getElementById("history");
    h.innerHTML = "<h3>History</h3>";

    data.forEach(x => {
        h.innerHTML += `<div class='conf'>${x.input} → ${x.decision} (${x.confidence}%)</div>`;
    });
}

/* VOICE COMMAND */
function startVoice() {
    let recognition = new (window.SpeechRecognition || window.webkitSpeechRecognition)();
    recognition.lang = "en-US";

    recognition.onresult = function(event) {
        document.getElementById("msg").value = event.results[0][0].transcript;
    };

    recognition.start();
}