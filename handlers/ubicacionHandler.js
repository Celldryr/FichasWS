const { enviarAUsuario } = require("../state/store");

function manejarMensajeUbicacion(ws, userData, data) {
  // 1. Admin solicita ubicación a un técnico
  if (data.event === "solicitar_ubicacion") {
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

  // 2. Técnico confirma y envía su ubicación hacia el Admin
  else if (data.event === "confirmar_ubicacion" && data.adminId) {
    const adminId = String(data.adminId);

    const enviado = enviarAUsuario(adminId, {
      event: "ubicacion_recibida",
      tecnicoId: userData.userId,
      tecnicoNombre: data.tecnicoNombre || `Usuario #${userData.userId}`,
      latitud: data.latitud,
      longitud: data.longitud,
    });

    if (enviado) {
      console.log(
        `✅ Técnico (${userData.userId}) envió ubicación a Admin (${adminId})`,
      );
    }
  }
}

module.exports = { manejarMensajeUbicacion };
