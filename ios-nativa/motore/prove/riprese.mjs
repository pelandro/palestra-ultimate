// Riprese inventate, nella forma in cui le manda il telefono (App/Video/Tecnica.swift → «filmati-misure»). Nessun numero è di una persona vera.
const arco = (partenza, arrivo, minimo, massimo, primo = 0, altro = {}) => ({ partenza, arrivo, minimo, massimo, primo, ...altro });
// Una ripetizione di squat visto di lato: coscia nel punto più basso, busto nel punto più piegato, quanto si piega all'inizio della salita.
export const accosciata = ({ coscia = 0, busto = 40, primo = 2, i = 0, altro = {} } = {}) => ({
  dal: i * 4,
  inizio: i * 4 + 1.5,
  fine: i * 4 + 2.6,
  salita: 1.1,
  discesa: 1.4,
  sosta: 0.1,
  angoli: {
    ginocchio: arco(110 - coscia, 8, 5, 112 - coscia),
    anca: arco(100 - coscia, 6, 4, 102 - coscia),
    tronco: arco(busto - 1, 5, 3, busto, primo),
    coscia: arco(coscia, 84, coscia, 86),
    gamba: arco(30, 4, 2, 31),
    ...altro,
  },
});
export const davanti = ({ bacino = 0.02, dentro = 0.03, mani, i = 0 } = {}) => ({
  ...accosciata({ i }),
  angoli: {},
  bacinoLato: bacino,
  ginocchiaDentro: dentro,
  mani,
});
export const corpo = (ripetizioni, altro = {}) => ({
  metodo: 1,
  stimatore: 'vision',
  profilo: 'back_squat',
  vista: 'lato',
  apertura: 0.1,
  fps: 30,
  copertura: 1,
  difetti: [],
  ripetizioni,
  ...altro,
});
