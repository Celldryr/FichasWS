const WebSocket = require("ws");

// ws -> { userId, rol }
const clients = new Map();

// userId -> cantidad de tareas pendientes acumuladas
const tareasPendientesPorUsuario = new Map();

function enviarAUsuario(targetUserId, payloadObj) {
  let enviado = false;
  const mensajeStr = JSON.stringify(payloadObj);

  for (const [client, data] of clients.entries()) {
    if (
      client.readyState === WebSocket.OPEN &&
      data &&
      String(data.userId) === String(targetUserId)
    ) {
      client.send(mensajeStr);
      enviado = true;
    }
  }

  return enviado;
}

module.exports = {
  clients,
  tareasPendientesPorUsuario,
  enviarAUsuario,
};
