const jwt = require("jsonwebtoken");

const JWT_SECRET = process.env.JWT_SECRET || "tu_clave_jwt_secreta";

function autenticarConexion(reqUrl) {
  const urlParams = new URLSearchParams(reqUrl.split("?")[1]);
  // console.log(urlParams);
  const token = urlParams.get("token");

  if (!token) {
    return { userId: null, rol: null, autenticado: false };
  }

  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    const userId = String(decoded.sub || decoded.user_id || decoded.id);
    const rol =
      decoded.data?.role ||
      decoded.data?.rol ||
      decoded.role ||
      decoded.rol ||
      "tecnico";
    // const username = String(decoded.username);
    return { userId, rol, autenticado: true };
  } catch (err) {
    return {
      userId: null,
      rol: null,
      autenticado: false,
      error: err.message,
      // username: err.message,
    };
  }
}

module.exports = { autenticarConexion };
