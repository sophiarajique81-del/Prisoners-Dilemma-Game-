// =============================
// Prisoner's Dilemma Multiplayer Game
// =============================

// ✅ Firebase setup
const database = firebase.database();
let playerId = null;
let playerName = "Anonymous";

// =============================
// 1️⃣ Register Player
// =============================
function registerPlayer() {
  const nameInput = document.getElementById("playerName").value.trim();
  playerName = nameInput || "Anonymous";

  // Limit to 2 players
  database.ref("players").once("value").then(snapshot => {
    if (snapshot.numChildren() >= 2) {
      alert("Game is full! Try again later.");
      return;
    }

    // Create new player entry
    const playerRef = database.ref("players").push();
    playerId = playerRef.key;
    playerRef
      .set({
        name: playerName,
        choice: null,
        score: 0
      })
      .then(() => {
        console.log("✅ Player registered");
        document.getElementById("status").innerText = `✅ You joined as ${playerName}`;
        document.getElementById("result").innerText = "";
      })
      .catch(err => console.error("Firebase write failed:", err));

    // Auto-remove on disconnect
    playerRef.onDisconnect().remove();
  });
}

// =============================
// 2️⃣ Make a Choice
// =============================
function choose(choice) {
  if (!playerId) {
    alert("Please join the game first!");
    return;
  }

  database.ref("players/" + playerId + "/choice").set(choice);
  document.getElementById("status").innerText = `🕹️ You chose ${choice}`;
}

// =============================
// 3️⃣ Listen for Player Changes
// =============================
database.ref("players").on("value", snapshot => {
  const players = snapshot.val();
  const ids = Object.keys(players || {});
  if (ids.length !== 2) return; // wait for both players

  const [p1, p2] = ids.map(id => players[id]);

  // If one has chosen but not both
  if ((p1.choice && !p2.choice) || (!p1.choice && p2.choice)) {
    document.getElementById("result").innerText = "⏳ Waiting for the other player to choose...";
    return;
  }

  // ✅ If both have chosen, proceed with scoring
  if (p1.choice && p2.choice) {
    // Use roundLock to avoid duplicate scoring
    database.ref("game/roundLock").once("value").then(lockSnap => {
      if (lockSnap.val()) return; // already processed
      database.ref("game/roundLock").set(true);

      const emojiMap = { Cooperate: "🤝", Defect: "🖕🏼" };
      let scores = { [ids[0]]: 0, [ids[1]]: 0 };

      // Scoring logic
      if (p1.choice === "Cooperate" && p2.choice === "Cooperate") {
        scores[ids[0]] = 50;
        scores[ids[1]] = 50;
      } else if (p1.choice === "Defect" && p2.choice === "Cooperate") {
        scores[ids[0]] = 80;
        scores[ids[1]] = 0;
      } else if (p1.choice === "Cooperate" && p2.choice === "Defect") {
        scores[ids[0]] = 0;
        scores[ids[1]] = 80;
      } else {
        scores[ids[0]] = 20;
        scores[ids[1]] = 20;
      }

      // Update total scores
      const p1Score = typeof p1.score === "number" ? p1.score : 0;
      const p2Score = typeof p2.score === "number" ? p2.score : 0;

      Promise.all([
        database.ref("players/" + ids[0] + "/score").set(p1Score + scores[ids[0]]),
        database.ref("players/" + ids[1] + "/score").set(p2Score + scores[ids[1]])
      ]).then(() => {
        // Display round result for everyone
        const resultText =
          `${p1.name} chose ${emojiMap[p1.choice]}\n` +
          `${p2.name} chose ${emojiMap[p2.choice]}\n` +
          `\nScores:\n${p1.name}: ${p1Score + scores[ids[0]]}\n` +
          `${p2.name}: ${p2Score + scores[ids[1]]}`;

        database.ref("game/roundResult").set({
          text: resultText,
          timestamp: Date.now()
        });

        // Unlock round after a short delay (so next round possible)
        setTimeout(() => {
          database.ref("game/roundLock").set(false);
        }, 1000);
      });
    });
  }
});

// =============================
// 4️⃣ Show Result to Everyone
// =============================
database.ref("game/roundResult").on("value", snapshot => {
  const data = snapshot.val();
  if (data && data.text) {
    document.getElementById("result").innerHTML = data.text.replace(/\n/g, "<br>");
  }
});

// =============================
// 5️⃣ Reset Game
// =============================
function resetGame() {
  database.ref("players").once("value").then(snapshot => {
    const players = snapshot.val();
    if (!players) return;

    // Reset all scores and choices
    Object.keys(players).forEach(id => {
      database.ref("players/" + id).update({
        score: 0,
        choice: null
      });
    });

    // Clear round data
    database.ref("game").remove();

    document.getElementById("result").innerText = "🧹 Game has been reset.";
    document.getElementById("status").innerText = "";
    console.log("Scores and choices reset.");
  });
}
