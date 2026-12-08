# Weenat

Las estaciones agrometeorológicas [Weenat](https://weenat.com) en Gladys: temperatura, humedad, lluvia, viento, punto de rocío, radiación solar, humectación foliar y temperatura del suelo de sus parcelas, con alertas de helada, lluvia y estación sin conexión.

La integración lee la nube de Weenat (el servicio en línea de la aplicación Weenat). Las estaciones no tienen acceso local: envían sus medidas a Weenat por la red móvil.

## Instalación

1. En Gladys, abra **Integraciones** y luego la tienda de integraciones externas.
2. Busque **Weenat** y haga clic en **Instalar**.
3. Espere a que arranque el contenedor: la integración aparece en la lista.

## Configuración

En la pestaña **Configuración** de la integración:

- **Correo electrónico** y **Contraseña**: los de su cuenta Weenat (la aplicación o [app.weenat.com](https://app.weenat.com)). La contraseña se queda en Gladys y nunca se escribe en los registros.
- **Intervalo de actualización**: frecuencia de lectura de Weenat, 900 segundos (15 minutos) por defecto. Las estaciones envían sus medidas cada 15 a 60 minutos: leer más a menudo no aporta nada.
- **Umbral de alerta de helada**: la alerta empieza cuando la temperatura de una parcela baja a este valor (0 °C por defecto) y termina medio grado por encima.
- **Sin conexión tras**: una estación sin nueva medida durante estas horas (6 por defecto) se indica como sin conexión.

Guarde: la integración se conecta y muestra su estado. El botón **Probar la conexión** indica el número de parcelas encontradas, o el motivo de un fallo (credenciales rechazadas, Weenat no disponible).

## Dispositivos

Cada **parcela** de su cuenta Weenat se convierte en un dispositivo «Weenat _nombre de la parcela_» en la pestaña **Descubrimiento**. Añada las que le interesen. Una parcela sin sensores no se propone.

Un dispositivo solo tiene las medidas que sus sensores envían realmente:

| Medida                         | Código Weenat | Unidad  |
| ------------------------------ | ------------- | ------- |
| Temperatura                    | `T`           | °C      |
| Humedad                        | `U`           | %       |
| Lluvia de la última hora       | `RR`          | mm      |
| Lluvia de las últimas 24 horas | `RR`          | mm      |
| Velocidad del viento           | `FF`          | km/h    |
| Ráfaga de viento               | `FXY`         | km/h    |
| Punto de rocío                 | `T_DEW`       | °C      |
| Temperatura húmeda             | `T_WET`       | °C      |
| Temperatura del suelo          | `T_SOIL`      | °C      |
| Radiación solar                | `SSI`         | W/m²    |
| Duración de humectación foliar | `LW_D`        | minutos |

Los nombres de las medidas están en inglés: puede cambiarlos en Gladys, la integración no los sobrescribe. Si añade un sensor a una parcela, lance una nueva búsqueda en **Descubrimiento** y haga clic en **Actualizar**.

## Escenas y paneles

### Disparadores

Cada uno puede limitarse a una parcela:

- **Nueva medida Weenat**: una parcela recibió una nueva medida. Variables: parcela, temperatura, humedad, lluvia de la última hora y de 24 horas, viento, hora de la medida.
- **Alerta de helada**: la temperatura bajó al umbral de helada (**Inicio**) o volvió a subir medio grado por encima (**Fin**). Variables: parcela, alerta, temperatura, umbral.
- **Empieza o termina la lluvia**: llovió en la última hora tras una hora seca (**Inicio**), o la lluvia paró (**Fin**). Variables: parcela, estado, lluvia de la última hora.
- **Estación sin conexión o de vuelta**: ninguna medida durante el plazo configurado (**Sin conexión**), o las medidas volvieron (**En línea**). Variables: parcela, estado, hora de la última medida.

Cada evento se emite una vez por cambio: una helada que dura no repite su alerta, y reiniciar la integración en plena helada no la vuelve a emitir.

### Acciones

- **Actualizar Weenat**: lee ahora las últimas medidas de todas las parcelas. Resultados: parcelas leídas, parcelas con nueva medida. Los disparadores que revela esta lectura se emiten en la siguiente actualización, para que una escena nunca entre en bucle.
- **Leer las medidas de una parcela**: pone la temperatura, la humedad, la lluvia (1 h y 24 h), el viento, la hora de la medida y el estado de la estación a disposición de las siguientes acciones (para un mensaje, una condición…).

### Widget

El widget **Parcela Weenat** muestra, para la parcela elegida (o la primera de la cuenta): temperatura, humedad, lluvia en 24 horas y viento, la curva de temperatura de las últimas 24 horas, la antigüedad de la última medida, el estado de la estación y de la helada, y un botón **Actualizar**.

## Ayuda

¿Una pregunta o un problema? Pregunte en el [foro de la comunidad Gladys](https://community.gladysassistant.com) o abra un issue en el [repositorio de GitHub](https://github.com/prohand/gladys-weenat/issues).
