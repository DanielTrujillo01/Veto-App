# Seeds

`local-demo.sql` crea cuentas, aliados, citas, reseñas, pedidos y otros datos deterministas para
probar localmente. Se ejecuta solo con `docker compose up` mediante `db/seed-local.mjs`, que
restringe la conexión al servicio Compose `db`. El seed es idempotente y no modifica los registros
existentes.

Las cuentas de demostración y los escenarios cubiertos están descritos en
[`docs/local-testing.md`](../../docs/local-testing.md). Los catálogos básicos (especies, tipos de
servicio y categorías) siguen definidos en la migración `0001_baseline.sql`.
