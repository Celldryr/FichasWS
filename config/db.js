const { Client, Pool } = require("pg");

const pgConfig = {
  host: process.env.DB_HOST || "127.0.0.1",
  port: process.env.DB_PORT || 5432,
  database: process.env.DB_NAME || "ficha_DB",
  user: process.env.DB_USER || "postgres",
  password: process.env.DB_PASS || "",
};

const pool = new Pool(pgConfig);

function iniciarPostgreSQL(onNotificationCallback) {
  const pgClient = new Client(pgConfig);

  pgClient.connect(async (err) => {
    if (err) {
      console.error("Error conectando a PostgreSQL:", err.stack);
      return;
    }
    console.log("Conectado a PostgreSQL exitosamente.");

    // Limpia cualquier estado online residual de un reinicio previo
    try {
      await pool.query('UPDATE "User" SET is_online = false');
    } catch (e) {
      console.error("⚠️ No se pudo limpiar is_online inicial:", e.message);
    }

    pgClient.query("LISTEN app_events", (err) => {
      if (err) {
        console.error("Error al ejecutar LISTEN:", err);
      } else {
        console.log('Escuchando canal "app_events" de PostgreSQL...\n');
      }
    });
  });

  pgClient.on("notification", onNotificationCallback);

  return pgClient;
}

module.exports = { iniciarPostgreSQL, pool };
