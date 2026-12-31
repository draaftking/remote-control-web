const express = require("express");
const http = require("http");
const WebSocket = require("ws");
const path = require("path");

const app = express();
const server = http.createServer(app);
const wss = new WebSocket.Server({ server });

app.use(express.static(path.join(__dirname, "public")));

app.get("/health", (req, res) => {
  res.json({ ok: true });
});

const rooms = new Map();

wss.on("connection", socket => {
  let roomName = null;

  socket.on("message", raw => {
    let msg;

    try {
      msg = JSON.parse(raw.toString());
    } catch {
      return;
    }

    if (msg.type === "join") {
      const room = String(msg.room || "");

      if (!/^[a-zA-Z0-9_-]{4,48}$/.test(room)) {
        return;
      }

      const members = rooms.get(room) || new Set();

      if (members.size >= 2) {
        socket.send(JSON.stringify({
          type: "error",
          message: "Sala cheia"
        }));
        return;
      }

      roomName = room;
      members.add(socket);
      rooms.set(room, members);

      socket.send(JSON.stringify({
        type: "joined",
        room
      }));

      return;
    }

    if (!roomName) return;

    const members = rooms.get(roomName);

    if (!members) return;

    if (!["offer", "answer", "ice", "hangup"].includes(msg.type)) {
      return;
    }

    for (const peer of members) {
      if (peer !== socket && peer.readyState === WebSocket.OPEN) {
        peer.send(JSON.stringify(msg));
      }
    }
  });

  socket.on("close", () => {
    if (!roomName) return;

    const members = rooms.get(roomName);

    if (!members) return;

    members.delete(socket);

    for (const peer of members) {
      peer.send(JSON.stringify({
        type: "peer-left"
      }));
    }

    if (members.size === 0) {
      rooms.delete(roomName);
    }
  });
});

const PORT = process.env.PORT || 3000;

server.listen(PORT, "0.0.0.0", () => {
  console.log("Remote Control Web iniciado na porta " + PORT);
});
