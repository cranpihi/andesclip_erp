# AndesClip ERP

Administración de arriendos para corredores, conectada a AndesClip. Next.js 16 + Supabase, publicado en Vercel.

| Ruta | Quién | Para qué |
|---|---|---|
| `/` | Corredor | Compromisos en orden de fecha: cobros, pagos por confirmar, liquidaciones, términos, reajustes y tareas del CRM de AndesClip |
| `/contratos`, `/contratos/[id]` | Corredor | Contratos, cobros, pagos, liquidación al propietario, reajuste y término |
| `/compromisos` | Arrendatario y propietario | Qué se debe, informar un pago, liquidaciones recibidas |

## Conexión con AndesClip

- **Misma cuenta:** usa el Auth del proyecto Supabase de AndesClip (`icyadcdizehwxnzrltxb`).
- **Base propia:** tablas en el esquema `erp`, que no se expone en la API. Se entra solo por las funciones `public.erp_*` y `public.mis_compromisos`.
- **Lee de AndesClip:** avisos de arriendo, tareas del CRM, equipo de la corredora y UF diaria. **Escribe** solo en `notificaciones`.
- **Quién ve qué:** el corredor, lo suyo; el administrador de la corredora, lo de su equipo en solo lectura; arrendatario y propietario, los contratos registrados con su correo confirmado.

## Reglas

- Un cron diario (`erp-diario`) crea los cobros hasta 35 días adelante y envía recordatorios a la campana de AndesClip.
- Un cobro en UF usa la UF del día de vencimiento. Si se paga antes, la del día del pago. Al registrar un pago, el monto en pesos queda fijo.
- La liquidación toma los arriendos confirmados sin liquidar, menos comisión, IVA opcional y descuentos.
- El ERP registra pagos y transferencias: no mueve dinero.

## Desarrollo

```bash
npm install
npm run dev
npm run typecheck
PGHOST=localhost PGUSER=postgres npm run probar-bd   # prueba la migración en un Postgres local
```

Variables opcionales en `.env.example`.
