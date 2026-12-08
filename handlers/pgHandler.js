const WebSocket = require("ws");
const { clients, tareasPendientesPorUsuario } = require("../state/store");

function manejarNotificacionPG(msg) {
  if (msg.channel !== "app_events") return;

  console.log("⚡ Evento PostgreSQL recibido:", msg.payload);

  try {
    const payload = JSON.parse(msg.payload);
    let retransmitidos = 0;

    // 1. Incrementar acumulador en memoria si es INSERT
    if (payload.action === "INSERT" && payload.target_user_id) {
      const targetId = String(payload.target_user_id);
      const acumuladoActual = tareasPendientesPorUsuario.get(targetId) || 0;
      tareasPendientesPorUsuario.set(targetId, acumuladoActual + 1);
      console.log(
        `📌 Contador en memoria para User ID ${targetId}: ${acumuladoActual + 1} tareas.`,
      );
    }

    // 2. Retransmitir a clientes conectados
    for (const [client, clientData] of clients.entries()) {
      if (client.readyState !== WebSocket.OPEN) continue;

      // Creación de tarea -> técnico asignado
      if (
        payload.action === "INSERT" &&
        String(clientData.userId) === String(payload.target_user_id)
      ) {
        client.send(msg.payload);
        retransmitidos++;
        tareasPendientesPorUsuario.set(String(clientData.userId), 0);
      }
      // Finalización de tarea -> administradores
      else if (payload.action === "UPDATE" && clientData.rol === "admin") {
        client.send(msg.payload);
        retransmitidos++;
      }
    }

    console.log(`📤 Evento retransmitido a ${retransmitidos} cliente(s).\n`);
  } catch (error) {
    console.error("❌ Error al procesar payload JSON de PG:", error);
  }
}

module.exports = { manejarNotificacionPG };
