// The body figure: 30 muscle parts, drawn for kaeji. Each path is one half; mirror() makes the other (the figure is 200 wide).
// View box for the whole figure: "8 4 184 432". Part ids are stored with people's own exercises, so never rename one.
export const mirror = (d) => d.replace(/([\d.]+) ([\d.]+)/g, (_, x, y) => `${Math.round((200 - x) * 100) / 100} ${y}`);
export const whole = (d) => d + mirror(d);

export const GROUPS = ['Chest', 'Back', 'Shoulders', 'Arms', 'Core', 'Quads', 'Hamstrings', 'Glutes and hips', 'Calves'];

export const MUSCLES = [
  { id: 'upper-chest', name: 'Upper chest', group: 'Chest', side: 'front', d: 'M98 93C88 91 77 92 71 94C74 99 74 102 72 104C82 102 92 103 98 107Z' },
  { id: 'mid-chest', name: 'Middle chest', group: 'Chest', side: 'front', d: 'M98 109C91 104 80 104 70 106C64 110 60 116 58 124C70 128 86 128 98 124Z' },
  { id: 'lower-chest', name: 'Lower chest', group: 'Chest', side: 'front', d: 'M98 126C86 130 70 130 58 127C60 136 68 142 78 142C88 142 96 138 98 133Z' },
  { id: 'lats', name: 'Lats', group: 'Back', side: 'back', d: 'M61 141C62 154 66 168 72 182C80 180 90 178 96 170C93 160 89 150 83 142C81 136 81 132 81 129C76 136 69 141 61 141Z' },
  { id: 'teres-major', name: 'Teres major', group: 'Back', side: 'back', d: 'M55 127C56 132 58 136 61 138C68 138 75 134 80 127C72 130 62 130 55 127Z' },
  { id: 'rhomboids', name: 'Rhomboids', group: 'Back', side: 'back', d: 'M89 123L79 113C81 122 82 130 84 138C87 142 91 144 92 143C90 136 89 130 89 123Z' },
  { id: 'upper-traps', name: 'Upper traps', group: 'Back', side: 'back', d: 'M98 66C94 70 91 74 90 78C84 84 74 87 64 90C74 95 88 97 98 104Z' },
  { id: 'mid-traps', name: 'Middle traps', group: 'Back', side: 'back', d: 'M98 106C88 99 76 97 68 97C72 104 84 112 98 124Z' },
  { id: 'lower-traps', name: 'Lower traps', group: 'Back', side: 'back', d: 'M98 128L91 125C92 138 95 150 98 160Z' },
  { id: 'lower-back', name: 'Lower back', group: 'Back', side: 'back', d: 'M98 164C96 174 88 180 78 184C78 194 82 204 86 210L98 214Z' },
  { id: 'front-delts', name: 'Front delts', group: 'Shoulders', side: 'front', d: 'M64 90C56 94 52 102 51 114C52 120 54 124 56 125C60 116 64 108 72 101C72 96 69 91 64 90Z' },
  { id: 'side-delts', name: 'Side delts', group: 'Shoulders', side: 'front', d: 'M61 90C48 93 43 102 43 116C43 122 46 128 52 132C54 130 54 127 53 124C49 114 50 100 61 90Z' },
  { id: 'rear-delts', name: 'Rear delts', group: 'Shoulders', side: 'back', d: 'M62 92C50 94 44 102 43 116C44 122 47 126 51 128C55 120 62 112 72 108C68 102 64 97 62 92Z' },
  { id: 'rotator-cuff', name: 'Rotator cuff', group: 'Shoulders', side: 'back', d: 'M74 108C66 111 59 117 56 124C62 126 72 127 80 124C80 118 78 112 74 108Z' },
  { id: 'biceps', name: 'Biceps', group: 'Arms', side: 'front', d: 'M55 130C49 132 44 138 41 148C38 158 38 166 42 170C47 168 52 158 55 146C57 140 57 134 55 130Z' },
  { id: 'triceps', name: 'Triceps', group: 'Arms', side: 'back', d: 'M54 130C50 138 48 148 48 160C52 154 56 146 57 138C57 134 56 131 54 130ZM50 131C43 136 39 146 38 158C40 164 43 166 46 163C46 150 47 140 50 131Z' },
  { id: 'forearms', name: 'Forearms', group: 'Arms', side: 'front', d: 'M39 168C33 176 27 192 25 208C27 212 31 212 33 208C39 194 46 180 48 170C45 172 42 172 39 168Z' },
  { id: 'upper-abs', name: 'Upper abs', group: 'Core', side: 'front', d: 'M98 144L86 146C83 152 84 158 86 160L98 159ZM98 161L86 162C84 168 84 174 86 177L98 177Z' },
  { id: 'lower-abs', name: 'Lower abs', group: 'Core', side: 'front', d: 'M98 179L86 179C84 186 85 194 87 198L98 199ZM98 201L87 200C88 212 93 226 98 234Z' },
  { id: 'obliques', name: 'Obliques', group: 'Core', side: 'front', d: 'M81 148C74 148 68 144 64 140C66 154 70 168 71 182C69 192 68 200 68 206C76 210 82 214 87 220C84 204 81 190 81 178C81 168 80 158 81 148Z' },
  { id: 'rectus-femoris', name: 'Rectus femoris', group: 'Quads', side: 'front', d: 'M76 220C71 240 71 268 78 298C82 304 86 300 87 294C88 276 84 250 76 220Z' },
  { id: 'outer-quad', name: 'Outer quad', group: 'Quads', side: 'front', d: 'M72 216C64 226 60 246 61 268C62 288 66 302 72 308C76 308 77 304 76 300C70 270 69 240 72 216Z' },
  { id: 'inner-quad', name: 'Inner quad', group: 'Quads', side: 'front', d: 'M89 274C93 282 93 294 91 304C88 314 82 316 79 310C81 304 88 302 89 294Z' },
  { id: 'inner-thigh', name: 'Inner thigh', group: 'Glutes and hips', side: 'front', d: 'M98 240C92 232 84 222 78 218C82 240 88 262 94 280C97 268 98 254 98 240Z' },
  { id: 'glute-max', name: 'Glute max', group: 'Glutes and hips', side: 'back', d: 'M98 217L87 214C78 220 66 226 62 234C62 250 72 258 84 257C94 255 98 250 98 242Z' },
  { id: 'glute-med', name: 'Glute med', group: 'Glutes and hips', side: 'back', d: 'M84 212C76 206 69 204 67 206C64 214 62 222 62 228C70 222 78 218 84 212Z' },
  { id: 'outer-hamstring', name: 'Outer hamstring', group: 'Hamstrings', side: 'back', d: 'M64 256C61 272 63 292 69 310C72 314 75 310 75 304C76 288 76 272 76 260C72 260 67 259 64 256Z' },
  { id: 'inner-hamstring', name: 'Inner hamstring', group: 'Hamstrings', side: 'back', d: 'M79 261C79 280 79 296 82 310C85 314 88 308 89 302C93 288 96 272 97 256C92 260 86 262 79 261Z' },
  { id: 'upper-calf', name: 'Upper calf', group: 'Calves', side: 'back', d: 'M70 326C64 340 62 356 67 368C72 372 76 366 76 358C77 346 76 334 74 328ZM79 328C78 342 78 356 80 366C84 372 90 368 91 358C92 346 90 336 87 328Z' },
  { id: 'lower-calf', name: 'Lower calf', group: 'Calves', side: 'back', d: 'M69 374C71 386 74 396 76 404L84 404C86 396 87 386 88 374C82 376 76 372 69 374Z' },
];

// The outline behind the muscles, and muscles drawn only so the figure looks whole (not tracked, never lit).
export const OUTLINE = 'M100 10C86 10 80 20 81 36C82 48 87 58 91 62L90 76C84 82 72 85 60 88C48 91 42 100 41 114C40 128 37 138 34 150C29 166 25 184 22 204C20 212 16 220 14 230C12 240 14 250 18 252C23 254 27 246 29 236C31 226 32 218 35 208C42 192 48 176 51 160C54 150 57 142 59 134C61 150 67 166 69 182C68 196 64 208 62 222C58 244 57 268 62 292C65 306 68 314 67 326C62 344 60 360 66 380C70 394 73 404 72 414C68 422 62 428 64 432C70 436 84 434 88 428C89 418 86 408 87 396C92 376 94 358 90 340C88 328 90 316 92 304C96 282 99 262 100 240Z';
export const FILLER = { front: 'M91 68C88 78 78 83 66 87C76 88 88 88 97 90L97 78ZM70 334C65 346 64 362 69 380C72 384 76 380 76 372C77 356 76 342 70 334ZM84 336C89 346 91 360 87 376C84 382 81 376 81 368C80 356 81 344 84 336Z', back: 'M39 168C33 176 27 192 25 208C27 212 31 212 33 208C39 194 46 180 48 170C45 172 42 172 39 168Z' };
