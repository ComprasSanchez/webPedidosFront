// features/sobrestock/constants.js

// "Queda pendiente": no es un motivo para descartar lo que falta, es dejarlo pendiente. El servidor crea una solicitud nueva con
// el resto, así la sucursal puede mandar de a poco y terminar después.
export const MOTIVO_PENDIENTE = "Queda pendiente";

// Sucursal: por qué manda menos de lo pedido
export const MOTIVOS_ARMADO = [MOTIVO_PENDIENTE, "No tengo stock físico", "No lo encontré", "Producto vencido o en mal estado", "Otro"];

// Depósito: por qué recibe menos de lo enviado
export const MOTIVOS_RECEPCION = ["No llegó en la caja", "Llegó dañado o roto", "Llegó vencido", "Otro"];

export const ESTADOS_ENVIO = { solicitado: "Pendiente de armar", enviado: "Enviado", recibido: "Recibido", cancelado: "Cancelado" };
