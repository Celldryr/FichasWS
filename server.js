require("dotenv").config();
const WebSocket = require("ws");

const { autenticarConexion } = require("./utils/auth");
const { clients, tareasPendientesPorUsuario } = require("./state/store");
const { iniciarPostgreSQL } = require("./config/db");
const { manejarNotificacionPG } = require("./handlers/pgHandler");
const { manejarMensajeUbicacion } = require("./handlers/ubicacionHandler");

const PORT = process.env.WS_PORT || 8081;
const HEARTBEAT_INTERVAL_MS = 20000;

const wss = new WebSocket.Server({ port: PORT }, () => {
  console.log(`\n🚀 Servidor WebSocket corriendo en ws://localhost:${PORT}`);
});

// Iniciar escucha de PostgreSQL
iniciarPostgreSQL(manejarNotificacionPG);

// Detectar conexiones muertas (teléfonos sin red o suspendidos)
const heartbeatInterval = setInterval(() => {
  wss.clients.forEach((ws) => {
    if (ws.isAlive === false) {
      return ws.terminate();
    }
    ws.isAlive = false;
    ws.ping();
  });
}, HEARTBEAT_INTERVAL_MS);

// Manejo de conexiones WebSocket
wss.on("connection", (ws, req) => {
  ws.isAlive = true;
  ws.on("pong", () => {
    ws.isAlive = true;
  });

  const auth = autenticarConexion(req.url);
  const userData = { userId: auth.userId, rol: auth.rol };

  if (auth.autenticado && userData.userId) {
    // Si ya había una sesión vieja abierta del mismo usuario, la cerramos
    for (const [existingWs, existingData] of clients.entries()) {
      if (String(existingData.userId) === String(userData.userId)) {
        clients.delete(existingWs);
        existingWs.terminate();
      }
    }

    console.log(
      `🟢 Cliente autenticado -> User ID: ${userData.userId} | Rol: ${userData.rol}`,
    );

    const totalNuevas = tareasPendientesPorUsuario.get(userData.userId) || 0;

    ws.send(
      JSON.stringify({
        event: "tareas_nuevas_al_conectar",
        total: totalNuevas,
        title: "📋 Tareas Pendientes",
        message:
          totalNuevas === 0
            ? "No tienes tareas pendientes sin revisar."
            : totalNuevas === 1
              ? "Tienes 1 tarea nueva sin revisar."
              : `Tienes ${totalNuevas} tareas nuevas sin revisar.`,
      }),
    );

    if (totalNuevas > 0) {
      tareasPendientesPorUsuario.set(userData.userId, 0);
    }
  } else {
    console.log(
      auth.error
        ? `⚠️ Token inválido: ${auth.error}`
        : "ℹ️ Cliente conectado sin token JWT.",
    );
  }

  clients.set(ws, userData);

  // Enrutador de mensajes entrantes
  ws.on("message", (rawMessage) => {
    try {
      const data = JSON.parse(rawMessage.toString());
      manejarMensajeUbicacion(ws, userData, data);
    } catch (err) {
      console.error("❌ Error procesando mensaje WS:", err.message);
    }
  });

  ws.on("close", () => {
    console.log(
      `🔴 Cliente (User ID: ${userData.userId ?? "desconocido"}) desconectado.`,
    );
    clients.delete(ws);
  });

  ws.on("error", (error) => {
    console.error("Error en socket cliente:", error.message);
  });
});

wss.on("close", () => {
  clearInterval(heartbeatInterval);
});
