const { Client } = require("pg");

const pgConfig = {
  host: process.env.DB_HOST || "127.0.0.1",
  port: process.env.DB_PORT || 5432,
  database: process.env.DB_NAME || "ficha_DB",
  user: process.env.DB_USER || "postgres",
  password: process.env.DB_PASS || "",
};

function iniciarPostgreSQL(onNotificationCallback) {
  const pgClient = new Client(pgConfig);

  pgClient.connect((err) => {
    if (err) {
      console.error("❌ Error conectando a PostgreSQL:", err.stack);
      return;
    }
    console.log("🐘 Conectado a PostgreSQL exitosamente.");

    pgClient.query("LISTEN app_events", (err) => {
      if (err) {
        console.error("❌ Error al ejecutar LISTEN:", err);
      } else {
        console.log('📡 Escuchando canal "app_events" de PostgreSQL...\n');
      }
    });
  });

  pgClient.on("notification", onNotificationCallback);

  return pgClient;
}

module.exports = { iniciarPostgreSQL };
