Analiza todos los cambios realizados en mi código actual (git diff) y redacta un mensaje de commit completo, profesional y bien estructurado en español, alineado con la Historia de Usuario (HU) que acabo de implementar. 

Sigue estrictamente estas reglas: 

1. **Formato del título:** Usa el estándar _Conventional Commits_ integrando el ID de la HU:
   <tipo>(<alcance>): [<ID-HU>] <título atractivo e imperativo>
   _(Ejemplo: feat(auth): [HU-142] implementa inicio de sesión biométrico)_ 

- Detecta automáticamente el <ID-HU> leyendo el nombre de la rama actual (ej. feature/HU-142-...). Si no hay rama o número visible, usa [HU-XXX] para que yo lo rellene.

2. **Longitud del título:** Máximo 72 caracteres en total, en tiempo imperativo y sin punto final.
3. **Descripción detallada:** Agrega una línea en blanco después del título y redacta el cuerpo del mensaje dividido en: 

- **Objetivo (HU):** Un resumen breve de qué problema resuelve o qué valor aporta esta historia al usuario final.
- **Cambios principales:** Una lista con viñetas (-) explicando las modificaciones técnicas clave agrupadas por módulo o archivo relevante.
- **Impacto / Notas:** Menciona si hubo cambios en base de datos, variables de entorno o dependencias nuevas (omite esta sección si no aplica).

4. **Salida limpia:** Entrega únicamente el mensaje de commit dentro de un bloque de código para que pueda copiarlo o ejecutarlo directamente.
