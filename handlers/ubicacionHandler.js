const WebSocket = require("ws");
const { clients, enviarAUsuario } = require("../state/store");
const { pool } = require("../config/db");

async function manejarMensajeUbicacion(ws, userData, data) {
  if (data.event === "solicitar_ubicacion_todos") {
    if (userData.rol !== "admin") {
      ws.send(
        JSON.stringify({
          event: "ubicacion_error",
          message: "No tienes permisos para solicitar ubicaciones.",
        }),
      );
      return;
    }

    const tecnicosNotificados = new Set();

    for (const [clientWs, clientData] of clients.entries()) {
      if (
        clientWs.readyState === WebSocket.OPEN &&
        clientData.rol === "tecnico" &&
        clientData.userId
      ) {
        const tecnicoId = String(clientData.userId);
        if (!tecnicosNotificados.has(tecnicoId)) {
          tecnicosNotificados.add(tecnicoId);
          clientWs.send(
            JSON.stringify({
              event: "alerta_confirmar_ubicacion",
              adminId: userData.userId,
              title: "📍 Confirmación de Ubicación",
              message:
                "El administrador solicita confirmar tu ubicación actual.",
            }),
          );
        }
      }
    }

    if (tecnicosNotificados.size === 0) {
      ws.send(
        JSON.stringify({
          event: "ubicacion_error",
          message: "No hay técnicos conectados en este momento.",
        }),
      );
    } else {
      console.log(
        `📍 Admin (${userData.userId}) solicitó ubicación masiva a ${tecnicosNotificados.size} técnico(s).`,
      );
    }
  }

  // 2. Admin solicita ubicación a un técnico específico
  else if (data.event === "solicitar_ubicacion") {
    if (userData.rol !== "admin") {
      ws.send(
        JSON.stringify({
          event: "ubicacion_error",
          message: "No tienes permisos para solicitar ubicaciones.",
        }),
      );
      return;
    }

    const tecnicoId = String(data.tecnicoId);
    const enviado = enviarAUsuario(tecnicoId, {
      event: "alerta_confirmar_ubicacion",
      adminId: userData.userId,
      title: "📍 Confirmación de Ubicación",
      message: "El administrador solicita confirmar tu ubicación actual.",
    });

    if (!enviado) {
      ws.send(
        JSON.stringify({
          event: "ubicacion_error",
          message: "El técnico no está conectado en este momento.",
        }),
      );
    } else {
      console.log(
        `📍 Admin (${userData.userId}) solicitó ubicación a Técnico (${tecnicoId})`,
      );
    }
  }

  // 3. Técnico confirma y envía su ubicación hacia el Admin
  else if (data.event === "confirmar_ubicacion" && data.adminId) {
    const adminId = String(data.adminId);
    let username = null;

    try {
      const res = await pool.query(
        'SELECT username FROM public."User" WHERE id = $1',
        [Number(userData.userId)],
      );
      username = res.rows[0]?.username || null;
    } catch (err) {
      console.error(
        `❌ Error consultando username del técnico ${userData.userId}:`,
        err.message,
      );
    }

    const nombreFinal =
      username || data.tecnicoNombre || `Usuario #${userData.userId}`;

    const enviado = enviarAUsuario(adminId, {
      event: "ubicacion_recibida",
      tecnicoId: userData.userId,
      tecnicoNombre: nombreFinal,
      latitud: data.latitud,
      longitud: data.longitud,
    });

    if (enviado) {
      console.log(
        `✅ Técnico (${nombreFinal}) envió ubicación a Admin (${adminId})`,
      );
    }
  }
}

module.exports = { manejarMensajeUbicacion };
