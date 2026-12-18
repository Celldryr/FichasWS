require("dotenv").config();
const WebSocket = require("ws");

const { autenticarConexion } = require("./utils/auth");
const { clients, tareasPendientesPorUsuario } = require("./state/store");
const { iniciarPostgreSQL, pool } = require("./config/db");
const { manejarNotificacionPG } = require("./handlers/pgHandler");
const { manejarMensajeUbicacion } = require("./handlers/ubicacionHandler");

const PORT = process.env.WS_PORT || 8081;
const HEARTBEAT_INTERVAL_MS = 20000;

const wss = new WebSocket.Server({ port: PORT }, () => {
  console.log(`\n🚀 Servidor WebSocket corriendo en ws://localhost:${PORT}`);
});

async function actualizarEstadoUsuario(userId, isOnline) {
  if (!userId) return;
  try {
    await pool.query('UPDATE "User" SET is_online = $1 WHERE id = $2', [
      isOnline,
      userId,
    ]);

    const payload = JSON.stringify({
      event: "estado_usuario_cambiado",
      userId: String(userId),
      is_online: isOnline,
    });

    for (const [clientWs, clientData] of clients.entries()) {
      if (
        clientWs.readyState === WebSocket.OPEN &&
        clientData.rol === "admin"
      ) {
        clientWs.send(payload);
      }
    }
  } catch (err) {
    console.error(
      `❌ Error actualizando is_online para User ID ${userId}:`,
      err.message,
    );
  }
}

// Iniciar escucha de PostgreSQL
iniciarPostgreSQL(manejarNotificacionPG);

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
  const userData = {
    userId: auth.userId,
    rol: auth.rol,
  };

  if (auth.autenticado && userData.userId) {
    const yaEstabaConectado = Array.from(clients.values()).some(
      (c) => String(c.userId) === String(userData.userId),
    );

    clients.set(ws, userData);

    // Solo actualiza la BD y notifica a los admins si es la primera sesión abierta
    if (!yaEstabaConectado) {
      actualizarEstadoUsuario(userData.userId, true);
    }

    const totalSesiones = Array.from(clients.values()).filter(
      (c) => String(c.userId) === String(userData.userId),
    ).length;

    console.log(
      `🟢 Cliente autenticado -> User ID: ${userData.userId} | Rol: ${userData.rol} (Sesiones: ${totalSesiones})`,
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
    clients.set(ws, userData);
    console.log(
      auth.error
        ? `⚠️ Token inválido: ${auth.error}`
        : "ℹ️ Cliente conectado sin token JWT.",
    );
  }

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
    clients.delete(ws);

    if (userData.userId) {
      const restantes = Array.from(clients.values()).filter(
        (c) => String(c.userId) === String(userData.userId),
      ).length;

      if (restantes === 0) {
        console.log(
          `🔴 Cliente (User ID: ${userData.userId}) desconectado totalmente.`,
        );
        actualizarEstadoUsuario(userData.userId, false);
      } else {
        console.log(
          `🟡 Una sesión de User ID: ${userData.userId} cerró. Quedan: ${restantes}`,
        );
      }
    } else {
      console.log("🔴 Cliente desconocido desconectado.");
    }
  });

  ws.on("error", (error) => {
    console.error("Error en socket cliente:", error.message);
  });
});

wss.on("close", () => {
  clearInterval(heartbeatInterval);
});
