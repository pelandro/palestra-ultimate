// Video dimostrativi curati, uno o due per esercizio. Regole (vedi CLAUDE.md): mai link inventati o presi a memoria;
// ogni voce è stata cercata sul web e controllata con l'endpoint pubblico oEmbed di YouTube (titolo e canale
// corrispondono all'esercizio) il giorno `verifiedAt`. La descrizione del video non era consultabile in automatico:
// non è stata verificata. I link possono smettere di funzionare: l'utente può toglierli o aggiungerne di propri
// dalla scheda dell'esercizio, e l'app mostra sempre anche la ricerca di ripiego.
// Lingua: inglese (non è stato chiesto un italiano obbligatorio; dove manca un video italiano affidabile).
const V = (id, source, title, label, extra = {}) => ({ url: `https://www.youtube.com/watch?v=${id}`, label, source, title, lang: 'inglese', verifiedAt: '2026-11-23', ...extra });
// Seconda verifica (0.73): gli esercizi che la creazione guidata usa più spesso.
const D = (id, source, title, label) => V(id, source, title, label, { verifiedAt: '2026-12-27' });

export const VIDEO_CURATI = {
  back_squat: [V('7v_V6xiA_AA', 'Squat University', 'How to Perform A Back Squat', 'Tecnica del back squat')],
  front_squat: [V('uQeCK1vfj4E', 'Squat University', 'How to Perform A Front Squat', 'Tecnica del front squat')],
  goblet_squat: [V('pEGfGwp6IEA', 'OPEX Fitness', 'Goblet Squat - OPEX Exercise Library', 'Tecnica del goblet squat')],
  deadlift: [
    V('Q2oZnfmwpUU', 'Squat University', 'How to Properly Deadlift: Top Tips for a Strong and Healthy Spine', 'Tecnica dello stacco'),
    V('VL5Ab0T07e4', 'Jeff Nippard', 'Build A Bigger Deadlift With Perfect Technique (Conventional Form)', 'Stacco convenzionale, passo per passo'),
  ],
  trap_bar_deadlift: [V('FYx76NSijfU', 'OPEX Fitness', 'Trap Bar Deadlift', 'Tecnica dello stacco con trap bar')],
  rdl: [V('5bJEigM5iVg', 'Squat University', 'FIX Your RDL Form! (Ultimate Romanian Deadlift Tutorial)', 'Tecnica dello stacco rumeno')],
  hip_thrust: [V('qFxTNOiQIAU', 'Marie Wold (con Bret Contreras)', 'HOW TO: Do Hip Thrusts 🍑💥 Best Exercise For Glutes w/ Bret Contreras | Hip Thrust Exercise Demo', 'Tecnica dell\'hip thrust')],
  bulgarian_split_squat: [V('hiLF_pF3EJM', 'ATHLEAN-X', 'Stop F*cking Up Bulgarian Split Squats (PROPER FORM!)', 'Tecnica dello split squat bulgaro')],
  single_leg_rdl: [V('QiVFZZkwpNM', 'Born Fitness', 'Single-Leg RDL: How To (3 steps to proper form)', 'Tecnica dello stacco rumeno a una gamba')],
  single_leg_calf_raise: [V('4GTJRVAcSlQ', 'Movement As Medicine', 'Single Leg Calf Raise', 'Calf raise a una gamba')],
  step_down_controlled: [V('_x_eRKMDPL0', 'TheProactiveAthlete', 'Single Leg Step Down Regressions', 'Step-down: versioni più semplici')],
  db_bench_press: [V('sTYWWaunX8o', 'Born Fitness', 'Dumbbell Bench Press: How To (3 steps to proper form)', 'Tecnica della panca con manubri')],
  pull_up: [V('iBtL9nX2qOs', 'Chris Heria', 'How To Do The Perfect Pull Up', 'Tecnica delle trazioni')],
  face_pull: [V('ljgqer1ZpXg', 'ATHLEAN-X', 'STOP F*cking Up Face Pulls (PROPER FORM!)', 'Tecnica del face pull')],
  kb_swing: [V('6A0yJetx7hg', 'PureGym', 'How To Do A Kettlebell Swing Correctly', 'Tecnica del kettlebell swing')],
  hang_power_clean: [V('efHjodEVf9w', 'Catalyst Athletics', 'Hang Power Clean | Olympic Weightlifting Exercise Library', 'Tecnica dell\'hang power clean')],
  lateral_bound: [V('XDBHOQoAa3w', 'Champion Physical Therapy and Performance', 'Lateral Bound with Stick', 'Balzo laterale con stabilizzazione')],
  medball_scoop_toss: [V('28SgOY6CgHo', 'BB Sports Training', 'Med Ball Scoop Toss | Build Rotational Power & Backside Load', 'Scoop toss con palla medica')],
  pallof_press: [V('5_8d8vHgZvU', 'Girls Gone Strong', 'Pallof Press - How To Do Pallof Presses + Variations', 'Tecnica del Pallof press')],
  dead_bug: [V('bxn9FBrt4-A', 'NASM (National Academy of Sports Medicine)', 'How to do a Dead Bug | Proper Form & Technique | NASM', 'Tecnica del dead bug')],
  nordic_curl: [V('NZ31eKoPeIo', 'Bret Contreras Glute Guy', 'How to Perform Nordic Ham Curls Properly, Without a Partner', 'Nordic curl senza compagno')],
  copenhagen_plank: [V('nhGK-DxiGBE', 'Physio Plus Fitness', 'Short Lever Adductor Copenhagen Plank | Step-by-Step Tutorial', 'Copenhagen plank (versione a leva corta)')],
  copenhagen_adduction: [V('gkspeKkEu6k', 'Elite Performance Institute', 'Copenhagen Adduction Exercise (CAE)', 'Tecnica della Copenhagen adduction')],
  single_leg_balance: [D('Z9_ThjKQyOg', 'Children\'s Hospital Colorado', 'Exercises with an Athletic Trainer: Single Leg Balance', 'Equilibrio su una gamba, con un preparatore')],
  leg_curl: [D('SbSNUXPRkc8', 'PureGym', 'How To Do A Lying Leg Curl (Prone Leg Curl)', 'Leg curl da sdraiato')],
  cmj: [D('09yR5a4u-6A', 'Third Space London', 'How To Counter Movement Jump', 'Salto con contromovimento')],
  reverse_lunge: [D('Q2k3kYbtOcI', 'OPEX Fitness', 'Dumbbell Reverse Lunge', 'Affondo indietro con manubri')],
  lat_pulldown: [D('trZQjegcRx0', 'Muscle & Motion', 'How to Do a Lat Pulldown + Common Mistake', 'Lat machine e l\'errore più comune')],
  broad_jump: [D('z1IDJMMg024', 'Testosterone Nation', 'How to do the Broad Jump Properly', 'Tecnica del salto in lungo da fermo')],
  lateral_lunge: [D('Vx6mQXEj8kw', 'Born Fitness', 'Lateral Lunges: How To (3 steps to proper form)', 'Tecnica dell\'affondo laterale')],
  standing_calf_raise: [D('4HQ8Am9IuME', 'Mike Dewar | J2FIT Strength & Conditioning', 'Standing Calf Raise: Stop Bouncing, Start Growing', 'Calf raise in piedi, senza rimbalzo')],
  acceleration_sprint: [D('ViMOFdVSvao', 'Simple Speed Coach', 'Acceleration Phase (Sprinting) | Positioning & Angles to Improve First Step Speed', 'Posizioni nella fase di accelerazione')],
  push_up: [D('WDIpL0pjun0', 'NASM (National Academy of Sports Medicine)', 'How to do a Push-Up | Proper Form & Technique | NASM', 'Tecnica dei piegamenti')],
  barbell_bench_press: [D('CayG6UYqL8g', 'NASM (National Academy of Sports Medicine)', 'How to do a Barbell Bench Press | Proper Form & Technique | NASM', 'Tecnica della panca piana')],
  one_arm_db_row: [D('ZRSGpBUVcNw', 'PureGym', 'How To Do Single Arm Dumbbell Rows', 'Tecnica del rematore a un braccio')],
  side_plank: [D('44ND4bOB-T0', 'NASM (National Academy of Sports Medicine)', 'How to do a Side Plank  | Proper Form & Technique | NASM', 'Tecnica del plank laterale')],
  box_jump: [D('W5QzqIbEWvk', 'OPEX Fitness', 'Box Jump Step Down - OPEX Exercise Library', 'Salto sul box e discesa a piedi')],
  seated_cable_row: [D('OeLb503NZHk', 'The Healthy Habit', 'Seated Cable Row Tutorial: Build a Strong Back with Proper Form', 'Tecnica del pulley basso')],
  overhead_press: [D('cGnhixvC8uA', 'NASM (National Academy of Sports Medicine)', 'How to do a Barbell Overhead Press', 'Tecnica del military press')],
  split_squat: [D('4aqrcebiFZo', 'Born Fitness', 'Split Squat: How To (3 steps to proper form)', 'Tecnica dello split squat')],
  farmer_carry: [D('8OtwXwrJizk', 'PureGym', 'How To Do A Farmer\'s Walk (Farmer\'s Carry)', 'Tecnica del farmer carry')],
  plank: [D('mwlp75MS6Rg', 'NASM (National Academy of Sports Medicine)', 'How to do a Plank | Proper Form & Technique | NASM', 'Tecnica del plank')],
  pogo_jump: [D('s_qM8NDHp1k', 'Health & High Performance', 'Tips for the perfect Pogo', 'Consigli per i pogo')],
  decel_stick: [D('sdgPBkKNO4Y', 'Brandon Smitley', 'Sprint To Stick - THIRSTgym.com', 'Dallo sprint alla frenata')],
  leg_press: [D('p6SP92m6P-4', 'NatherInkFitness', '45° Leg Press | Proper Form & Technique | Nather Ink Fitness 💪', 'Tecnica della leg press a 45°')],
  bird_dog: [D('ufCbCMlJLAs', 'Winnipeg Regional Health Authority', 'Core-Strengthening Exercise: Bird Dog', 'Tecnica del bird dog')],
  chest_supported_row: [D('0-DXJiceG-0', 'OPEX Fitness', 'Chest Supported Incline Dumbbell Row - OPEX Exercise Library', 'Rematore con appoggio al petto')],
  db_shoulder_press: [D('0JfYxMRsUCQ', 'Bodybuilding.com', 'Dumbbell Shoulder Press | Exercise Guide', 'Shoulder press con manubri')],
  barbell_row: [D('bm0_q9bR_HA', 'NASM (National Academy of Sports Medicine)', 'How to do a Barbell Bent Over Row Pronated', 'Rematore con bilanciere, presa prona')],
  drop_landing: [D('wV3ozV9mcgo', 'Honest Fitness', 'Drop Landing', 'Atterraggio da un gradino')],
};
