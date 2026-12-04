# Cronos Plan — Programador de proyectos

Abra **index.html** con doble clic (Chrome o Edge). No requiere instalación; solo el mapa del módulo GeoEspacial necesita internet. Conserve la carpeta **lib/** junto a index.html. Los datos se guardan solos en el navegador; use *Exportar → Respaldo JSON* para copias de seguridad.

## Funciones
- **Árbol de proyectos** (panel izquierdo): *Todos los proyectos* muestra el consolidado (solo lectura) en todos los módulos; cada proyecto se ve y edita por separado.
- **Gantt interactivo**: arrastre la barra para mover, los bordes para cambiar duración, el triángulo inferior para el avance.
- **Dependencias**: arrastre el punto de una barra hasta otra (FS, SS, FF, SF) o escriba en la columna Predec. (ej. `2`, `1.3FS+2`, `4SS`). Clic en una flecha para editarla o borrarla.
- **Jerarquía (EDT)**: Tab / Shift+Tab para subordinar; las fases calculan fechas, avance y costo.
- **Hitos** (duración 0), **ruta crítica**, **auto-programación**, **línea base** con variación.
- **Cantidades**: cada tarea tiene unidad, cantidad programada y cantidad ejecutada (con registro por fecha). Si hay cantidad programada, el avance se calcula solo.
- **Dashboard**: curva S (programado, línea base, ejecutado), SPI, desviación, avance por semana y rendimientos por tarea.
- **Informes**: filtros por fase, fechas, tipo, estado, prioridad, unidad, ruta crítica, condición y avance; agrupación con subtotales, columnas a elección, exportación a Excel (CSV) y PDF. Incluye informe del registro de ejecución.
- **Costos (valor ganado)**: en cada tarea, las 6 categorías de costo (Transporte, Personal, Insumos, Maquinaria y Equipos, Campamentos, Subcontratos) muestran siempre un registro fijo con BAC y AC (editables) y PV y EV (calculados). PV = BAC × % programado a la fecha de corte; EV = BAC × % de avance. En **Ingresos** se registran los cobros (fecha de cobro y valor cobrado). **Resultado = Facturación − AC**, visible en la tarea, en Costos y en el Dashboard, junto con CV, SV, CPI y SPI.
- **Localización (GMS)**: las tareas de las fases *Taladros*, *Geofísica* e *In situ* tienen Latitud y Longitud en grados, minutos y segundos con hemisferio (N/S, E/O), datum WGS84, en *Configuración inicial*. Se guardan con el proyecto y salen en el JSON, en Excel (CSV, en GMS y decimal) y como columnas opcionales en Informes.
- **GeoEspacial**: mapa libre (Leaflet + mapas base de Esri, sin clave de API) con capas *Calles*, *Satélite*, *Satélite sin etiquetas*, *Topográfico* y *Gris claro*. Puntos coloreados por categoría con ventana de datos (coordenadas GMS, fechas, estado, avance, cantidades) y botones *Detalles*, *Ver en Gantt* y *Google Maps*. Lista lateral con filtros por categoría y estado y grupos colapsables (clic en el título del área o *Contraer/Expandir todo*); *Ubicar/Mover* asigna la posición con un clic en el mapa (Esc cancela). Coordenadas del cursor en GMS, escala, *Ajustar* y exportación **KML** (Google Earth / My Maps) y CSV. En *Todos los proyectos* muestra los puntos de todos (solo lectura).
- **CONFIGURACIÓN** (abajo en el panel izquierdo): información compartida por **todos los proyectos**, guardada aparte de cada proyecto.
  - **Personal** (ING/INS/OPE-###) y **Equipos** (TAL/GEO/INS-###): catálogo con código, nombre, detalle (cargo/contacto o marca/modelo/serie) y casilla *Activo*. No se puede eliminar un registro asignado a tareas (desmárquelo como inactivo).
  - Pestaña **Catálogo**: estado a la fecha elegida (*Disponible* / ocupado en Día o Noche y en qué proyecto), *Libre desde* y proyectos donde está asignado.
  - Pestaña **Ocupación**: calendario por turnos (1, 2 o 4 semanas) que cruza todos los proyectos, color por proyecto, % de ocupación, filtros Ocupados/Disponibles y por proyecto, **cruces** en rojo (mismo recurso en dos tareas o proyectos en el mismo turno) y exportación a Excel (CSV).
- **Recursos de la tarea**: en el panel de detalles, la sección *Recursos* asigna equipos y personal **eligiéndolos del catálogo**; cada opción indica si está disponible u ocupado en los días de la tarea. Turno: **Día (06:00–18:00)**, **Noche (18:00–06:00)** o **Día+Noche (24 h)**, en los días laborables de la tarea. ⚠ marca cruces con otras asignaciones. Los recursos que ya existían en proyectos se pasaron al catálogo automáticamente.
- **Tablero** por estado (arrastrar tarjetas) y **Resumen** con KPIs, hitos y atrasos.
- **Calendario**: días laborables, festivos, horas por jornada (botón *Proyecto*).
- **Exportar**: PDF/Imprimir, PNG, Excel (CSV), MS Project (XML), JSON. **Importar**: JSON y MS Project XML.

## Atajos
Insert o Ctrl+Enter: nueva tarea · Enter/F2: renombrar · Supr: eliminar · Alt+↑/↓: mover · Ctrl+Z / Ctrl+Y: deshacer/rehacer · Doble clic: detalles.
- **Panel de detalles**: organizado en secciones colapsables: *Configuración inicial* (nombre, tipo, fechas, prioridad, color, predecesoras, cantidad programada y presupuesto BAC por categoría), *Control de ejecución* (avance, estado, cantidad ejecutada, AC/PV/EV por categoría, cobros y resultado) y *Notas e indicadores*. El estado abierto/cerrado se conserva al cambiar de tarea. El panel se abre a la izquierda, junto al panel de navegación, como columna propia: el módulo consultado se reacomoda en el espacio restante (sin taparse) y el ancho del panel se ajusta arrastrando su borde derecho.
