const SIZE = 10;                           
const SHIP_SIZES = [4, 3, 3, 2, 2, 2, 1, 1, 1, 1]; 


const EMPTY = 0;   // порожньо
const SHIP = 1;    // є корабель (ще не підбитий)
const MISS = 2;    // промах
const HIT = 3;     // влучання

let playerGrid, enemyGrid;       // поля (двовимірні масиви 10x10)
let playerShips, enemyShips;     // списки кораблів, кожен корабель - масив клітинок [рядок, стовпець]
let gameOver = false;            // чи закінчена гра
let botBusy = false;             // true, поки ходить ПК (гравець у цей час кліки не робить)
let botHits = [];                // влучання бота по кораблю, який він зараз добиває



// Створює порожнє поле 10x10
function createGrid() {
  const grid = [];
  for (let r = 0; r < SIZE; r++) {
    const row = [];
    for (let c = 0; c < SIZE; c++) {
      row.push(EMPTY);
    }
    grid.push(row);
  }
  return grid;
}

// Перевіряє, чи клітинка всередині поля
function inField(r, c) {
  return r >= 0 && r < SIZE && c >= 0 && c < SIZE;
}

// Випадкове ціле число від 0 до max-1
function randomInt(max) {
  return Math.floor(Math.random() * max);
}


// Чи можна поставити корабель довжиною len з клітинки (row, col)?
// Кожна клітинка корабля і всі клітинки навколо неї мають бути без кораблів.
function canPlace(grid, row, col, len, horizontal) {
  for (let k = 0; k < len; k++) {
    const r = horizontal ? row : row + k;
    const c = horizontal ? col + k : col;

    if (!inField(r, c)) return false;   // вийшли за межі поля

    // дивимось на клітинку і всіх її сусідів (включно з діагональними)
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        const nr = r + dr;
        const nc = c + dc;
        if (inField(nr, nc) && grid[nr][nc] === SHIP) {
          return false;                 // поруч уже є корабель
        }
      }
    }
  }
  return true;
}

// Випадково розставляє всі кораблі. Повертає список кораблів.
function placeShips(grid) {
  const ships = [];
  for (const len of SHIP_SIZES) {
    // пробуємо випадкові місця, поки не знайдемо підходяще
    while (true) {
      const row = randomInt(SIZE);
      const col = randomInt(SIZE);
      const horizontal = randomInt(2) === 0;

      if (canPlace(grid, row, col, len, horizontal)) {
        const ship = [];
        for (let k = 0; k < len; k++) {
          const r = horizontal ? row : row + k;
          const c = horizontal ? col + k : col;
          grid[r][c] = SHIP;
          ship.push([r, c]);
        }
        ships.push(ship);
        break;   // корабель поставлено, беремо наступний
      }
    }
  }
  return ships;
}


// Знаходить корабель, якому належить клітинка (r, c)
function findShip(ships, r, c) {
  for (const ship of ships) {
    for (const cell of ship) {
      if (cell[0] === r && cell[1] === c) return ship;
    }
  }
  return null;
}

// Корабель потоплений, якщо всі його клітинки підбиті
function isSunk(grid, ship) {
  for (const cell of ship) {
    if (grid[cell[0]][cell[1]] !== HIT) return false;
  }
  return true;
}

// Усі кораблі потоплені - кінець гри
function allSunk(grid, ships) {
  for (const ship of ships) {
    if (!isSunk(grid, ship)) return false;
  }
  return true;
}

// Навколо потопленого корабля кораблів бути не може, тому
// позначаємо всі сусідні порожні клітинки як промахи
function markAround(grid, ship) {
  for (const cell of ship) {
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        const nr = cell[0] + dr;
        const nc = cell[1] + dc;
        if (inField(nr, nc) && grid[nr][nc] === EMPTY) {
          grid[nr][nc] = MISS;
        }
      }
    }
  }
}

// Можна ли стріляти в клітинку (ще не стріляли)?
function canShoot(grid, r, c) {
  return inField(r, c) && (grid[r][c] === EMPTY || grid[r][c] === SHIP);
}

// Постріл по полю. Повертає "miss", "hit" або "sunk".
function shoot(grid, ships, r, c) {
  if (grid[r][c] === SHIP) {
    grid[r][c] = HIT;
    const ship = findShip(ships, r, c);
    if (isSunk(grid, ship)) {
      markAround(grid, ship);
      return "sunk";
    }
    return "hit";
  }
  grid[r][c] = MISS;
  return "miss";
}

// Режим полювання: вибираємо випадкову клітинку, у яку ще не стріляли
function randomTarget() {
  const free = [];
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      if (canShoot(playerGrid, r, c)) free.push([r, c]);
    }
  }
  return free[randomInt(free.length)];
}

// Режим добивання: список клітинок, куди логічно стріляти після влучання
function getTargets() {
  const targets = [];

  if (botHits.length === 1) {
    // Влучили один раз - напрямок невідомий, пробуємо 4 сусідні клітинки
    const r = botHits[0][0];
    const c = botHits[0][1];
    const around = [[r - 1, c], [r + 1, c], [r, c - 1], [r, c + 1]];
    for (const cell of around) {
      if (canShoot(playerGrid, cell[0], cell[1])) targets.push(cell);
    }
  } else {
    // Влучили 2+ разів - напрямок відомий. Шукаємо краї підбитої лінії.
    let minR = SIZE, maxR = -1, minC = SIZE, maxC = -1;
    for (const hit of botHits) {
      if (hit[0] < minR) minR = hit[0];
      if (hit[0] > maxR) maxR = hit[0];
      if (hit[1] < minC) minC = hit[1];
      if (hit[1] > maxC) maxC = hit[1];
    }
    let ends;
    if (minR === maxR) {
      // корабель горизонтальний: стріляємо ліворуч і праворуч від лінії
      ends = [[minR, minC - 1], [minR, maxC + 1]];
    } else {
      // корабель вертикальний: стріляємо вище і нижче лінії
      ends = [[minR - 1, minC], [maxR + 1, minC]];
    }
    for (const cell of ends) {
      if (canShoot(playerGrid, cell[0], cell[1])) targets.push(cell);
    }
  }
  return targets;
}

// Хід бота
function botTurn() {
  if (gameOver) return;

  // вибираємо, куди стріляти
  let target;
  if (botHits.length > 0) {
    const targets = getTargets();
    target = targets[randomInt(targets.length)];
  } else {
    target = randomTarget();
  }

  const result = shoot(playerGrid, playerShips, target[0], target[1]);

  if (result === "hit") {
    botHits.push(target);      // запам'ятовуємо влучання
  } else if (result === "sunk") {
    botHits = [];              // корабель потоплений - повертаємось до полювання
  }

  draw();

  if (allSunk(playerGrid, playerShips)) {
    gameOver = true;
    setStatus("ПК переміг. Усі ваші кораблі потоплені.");
  } else if (result === "miss") {
    botBusy = false;
    setStatus("ПК схибив. Ваш хід!");
  } else {
    // влучив - ПК стріляє ще раз
    setStatus("ПК влучив і стріляє ще раз...");
    setTimeout(botTurn, 700);
  }
}

// Хід гравця

function onEnemyClick(r, c) {
  if (gameOver || botBusy) return;
  if (!canShoot(enemyGrid, r, c)) return;   // у цю клітинку вже стріляли

  const result = shoot(enemyGrid, enemyShips, r, c);
  draw();

  if (allSunk(enemyGrid, enemyShips)) {
    gameOver = true;
    setStatus("Ви перемогли! Усі кораблі ПК потоплені.");
  } else if (result === "miss") {
    botBusy = true;
    setStatus("Промах. Ходить ПК...");
    setTimeout(botTurn, 700);
  } else if (result === "sunk") {
    setStatus("Корабель потоплено! Стріляйте ще.");
  } else {
    setStatus("Влучання! Стріляйте ще.");
  }
}

// Малювання

// Малює одне поле. showShips: показувати кораблі чи ховати (для поля ПК)
function drawGrid(divId, grid, showShips, isEnemy) {
  const div = document.getElementById(divId);
  div.innerHTML = "";

  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      const cell = document.createElement("div");
      cell.className = "cell";

      const value = grid[r][c];
      if (value === HIT) {
        cell.classList.add("hit");
        cell.textContent = "X";
      } else if (value === MISS) {
        cell.classList.add("miss");
        cell.textContent = "•";
      } else if (value === SHIP && showShips) {
        cell.classList.add("ship");
      }

      if (isEnemy) {
        // у замиканні запам'ятовуємо r і c для кожної клітинки
        cell.onclick = function () {
          onEnemyClick(r, c);
        };
      }
      div.appendChild(cell);
    }
  }
}

function draw() {
  drawGrid("playerBoard", playerGrid, true, false);
  drawGrid("enemyBoard", enemyGrid, false, true);
}

function setStatus(text) {
  document.getElementById("status").textContent = text;
}

//  Початок гри 

function newGame() {
  playerGrid = createGrid();
  enemyGrid = createGrid();
  playerShips = placeShips(playerGrid);   // кораблі гравця теж ставляться випадково
  enemyShips = placeShips(enemyGrid);     // кораблі ПК
  gameOver = false;
  botBusy = false;
  botHits = [];
  draw();
  setStatus("Ваш хід. Клікніть на поле ПК.");
}

document.getElementById("btnNew").onclick = newGame;
newGame();
