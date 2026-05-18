// --- Configuration ---
let worldSize = 10
let roomWidth = 20
let roomHeight = 15

// Custom kinds: enemies, goal, bullets, cosmetic sword (Ghost — blade overlaps are manual)
let KindEnemy = SpriteKind.create()
let KindGoal = SpriteKind.create()
let KindBullet = SpriteKind.create()
let KindBladeVis = SpriteKind.create()


// Enemy data keys: "type" 0=普通 1=坦克(3HP慢) 2=射手(移動射擊), "hp", "cd", "lastSwing"
let EnemyTypeNormal = 0
let EnemyTypeTank = 1
let EnemyTypeTurret = 2

let SWORD_DAMAGE = 0.5
let swingSerial = 0
let TANK_HP = 3
let SHOOTER_HP = 2
let SHOOTER_FIRE_FRAMES = 180
let SHOOTER_WANDER_FRAMES = 40

// Facing: 0=右, 1=下, 2=左, 3=上
let DirRight = 0
let DirDown = 1
let DirLeft = 2
let DirUp = 3

// spriteDataOf returns a per-sprite key/value store (hp, type, cd). Uses .data on the sprite instance so the arcade-sprite-data extension is not required.
function spriteDataOf(s: Sprite): { [key: string]: number } {
    let anyS = s as any
    if (!anyS.data) {
        anyS.data = {}
    }
    return anyS.data as { [key: string]: number }
}

// spriteReadNum reads a numeric field from sprite.data with a default when missing.
function spriteReadNum(s: Sprite, key: string, defaultVal: number): number {
    let v = spriteDataOf(s)[key]
    if (v == undefined || v == null) {
        return defaultVal
    }
    return v
}

// spriteWriteNum writes a numeric field onto sprite.data.
function spriteWriteNum(s: Sprite, key: string, val: number) {
    spriteDataOf(s)[key] = val
}

// combatGrid: 0 = no room, 1 = combat room (not cleared), 2 = combat cleared (white interior)
let startX = 5
let startY = 5
let roomX = startX
let roomY = startY

let worldGrid: number[][] = []
let combatGrid: number[][] = []
for (let i = 0; i < worldSize; i++) {
    let row: number[] = []
    let cRow: number[] = []
    for (let j = 0; j < worldSize; j++) {
        row.push(0)
        cRow.push(0)
    }
    worldGrid.push(row)
    combatGrid.push(cRow)
}

let currentGenX = startX
let currentGenY = startY
worldGrid[startY][startX] = 1

for (let i = 0; i < 40; i++) {
    let dir = randint(0, 3)
    if (dir == 0 && currentGenY > 0) currentGenY--
    else if (dir == 1 && currentGenY < worldSize - 1) currentGenY++
    else if (dir == 2 && currentGenX > 0) currentGenX--
    else if (dir == 3 && currentGenX < worldSize - 1) currentGenX++

    worldGrid[currentGenY][currentGenX] = 1
}

for (let y = 0; y < worldSize; y++) {
    for (let x = 0; x < worldSize; x++) {
        if (worldGrid[y][x] == 1 && !(x == startX && y == startY)) {
            combatGrid[y][x] = Math.percentChance(50) ? 1 : 0
        }
    }
}

// 終點房：離起點曼哈頓距離最遠的房間（不當戰鬥房）
let endRoomX = startX
let endRoomY = startY
let endBest = -1
for (let y = 0; y < worldSize; y++) {
    for (let x = 0; x < worldSize; x++) {
        if (worldGrid[y][x] == 1 && !(x == startX && y == startY)) {
            let d = Math.abs(x - startX) + Math.abs(y - startY)
            if (d > endBest) {
                endBest = d
                endRoomX = x
                endRoomY = y
            }
        }
    }
}
if (endBest < 0) {
    let foundEnd = false
    for (let y = 0; y < worldSize && !foundEnd; y++) {
        for (let x = 0; x < worldSize; x++) {
            if (worldGrid[y][x] == 1 && (x != startX || y != startY)) {
                endRoomX = x
                endRoomY = y
                foundEnd = true
                break
            }
        }
    }
}
combatGrid[endRoomY][endRoomX] = 0

// 小地圖迷霧：未到過的格子不顯示房間
let visitedGrid: number[][] = []
for (let i = 0; i < worldSize; i++) {
    let vr: number[] = []
    for (let j = 0; j < worldSize; j++) {
        vr.push(0)
    }
    visitedGrid.push(vr)
}

// roomWallSaved[worldY][worldX] = interior wall cells for that room (persists after combat clear).
let roomWallSaved: { col: number, row: number }[][][] = []
for (let wy = 0; wy < worldSize; wy++) {
    let wxRow: { col: number, row: number }[][] = []
    for (let wx = 0; wx < worldSize; wx++) {
        wxRow.push([])
    }
    roomWallSaved.push(wxRow)
}

let mySprite: Sprite = null
let minimap: Sprite = null
let swingVis: Sprite = null

let savedHasUp = false
let savedHasDown = false
let savedHasLeft = false
let savedHasRight = false

let roomCombatActive = false
let roomEnemyCount = 0
let ignoreEnemyDestroys = false

let faceDir = DirRight
let swordCooldown = 0
let swingPhase = 0
let swingFaceDir = DirRight

let playerIFrames = 0

// White floor tile (16×16, color 1 = white in default palette) for cleared combat rooms
let whiteFloor = assets.tile`
    1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1
    1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1
    1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1
    1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1
    1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1
    1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1
    1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1
    1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1
    1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1
    1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1
    1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1
    1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1
    1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1
    1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1
    1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1
    1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1
    `

// enemySpawnMark 請在 tilemap「level2」的地板格上貼此圖塊，標記戰鬥房敵人生成點（進房後會還原成地板）。
let enemySpawnMark = assets.tile`
    1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1
    1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1
    1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1
    1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1
    1 1 1 1 1 1 5 5 5 5 1 1 1 1 1 1
    1 1 1 1 1 1 5 1 1 5 1 1 1 1 1 1
    1 1 1 1 1 1 5 1 1 5 1 1 1 1 1 1
    1 1 1 1 1 1 5 5 5 5 1 1 1 1 1 1
    1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1
    1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1
    1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1
    1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1
    1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1
    1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1
    1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1
    1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1
    `

// --- Sword art (12×12) per direction, 3 frames each = swing animation ---
function bladeImageRight(frame: number): Image {
    if (frame == 0) {
        return img`
            . . . . . . . . . . . .
            . . . . . 1 1 1 . . . .
            . . . . 1 1 1 1 1 . . .
            . . . 1 1 1 1 1 1 . . .
            . . . . 1 1 1 1 . . . .
            . . . . . 1 1 . . . . .
            . . . . . . . . . . . .
            . . . . . . . . . . . .
            . . . . . . . . . . . .
            . . . . . . . . . . . .
            . . . . . . . . . . . .
            . . . . . . . . . . . .
            `
    } else if (frame == 1) {
        return img`
            . . . . . . . . . . . .
            . . . . . . . 1 1 1 1 .
            . . . . . . 1 1 1 1 1 .
            . . . . . 1 1 1 1 1 1 .
            . . . . . . 1 1 1 1 . .
            . . . . . . . 1 1 . . .
            . . . . . . . . . . . .
            . . . . . . . . . . . .
            . . . . . . . . . . . .
            . . . . . . . . . . . .
            . . . . . . . . . . . .
            . . . . . . . . . . . .
            `
    } else {
        return img`
            . . . . . . . . . . . .
            . . . . . . . . 1 1 1 1
            . . . . . . . 1 1 1 1 1
            . . . . . . 1 1 1 1 1 1
            . . . . . . . 1 1 1 1 .
            . . . . . . . . 1 1 . .
            . . . . . . . . . . . .
            . . . . . . . . . . . .
            . . . . . . . . . . . .
            . . . . . . . . . . . .
            . . . . . . . . . . . .
            . . . . . . . . . . . .
            `
    }
}

function bladeImageLeft(frame: number): Image {
    if (frame == 0) {
        return img`
            . . . . . . . . . . . .
            . . . . 1 1 1 . . . . .
            . . . 1 1 1 1 1 . . . .
            . . . 1 1 1 1 1 1 . . .
            . . . . 1 1 1 1 . . . .
            . . . . . 1 1 . . . . .
            . . . . . . . . . . . .
            . . . . . . . . . . . .
            . . . . . . . . . . . .
            . . . . . . . . . . . .
            . . . . . . . . . . . .
            . . . . . . . . . . . .
            `
    } else if (frame == 1) {
        return img`
            . . . . . . . . . . . .
            . 1 1 1 1 . . . . . . .
            . 1 1 1 1 1 . . . . . .
            . 1 1 1 1 1 1 . . . . .
            . . 1 1 1 1 . . . . . .
            . . . 1 1 . . . . . . .
            . . . . . . . . . . . .
            . . . . . . . . . . . .
            . . . . . . . . . . . .
            . . . . . . . . . . . .
            . . . . . . . . . . . .
            . . . . . . . . . . . .
            `
    } else {
        return img`
            . . . . . . . . . . . .
            1 1 1 1 . . . . . . . .
            1 1 1 1 1 . . . . . . .
            1 1 1 1 1 1 . . . . . .
            . 1 1 1 1 . . . . . . .
            . . 1 1 . . . . . . . .
            . . . . . . . . . . . .
            . . . . . . . . . . . .
            . . . . . . . . . . . .
            . . . . . . . . . . . .
            . . . . . . . . . . . .
            . . . . . . . . . . . .
            `
    }
}

function bladeImageUp(frame: number): Image {
    if (frame == 0) {
        return img`
            . . . . . . . . . . . .
            . . . . . 1 . . . . . .
            . . . . 1 1 1 . . . . .
            . . . 1 1 1 1 1 . . . .
            . . . . 1 1 1 . . . . .
            . . . . . 1 . . . . . .
            . . . . . . . . . . . .
            . . . . . . . . . . . .
            . . . . . . . . . . . .
            . . . . . . . . . . . .
            . . . . . . . . . . . .
            . . . . . . . . . . . .
            `
    } else if (frame == 1) {
        return img`
            . . . . . 1 . . . . . .
            . . . . 1 1 1 . . . . .
            . . . 1 1 1 1 1 . . . .
            . . 1 1 1 1 1 1 1 . . .
            . . . 1 1 1 1 1 . . . .
            . . . . 1 1 1 . . . . .
            . . . . . 1 . . . . . .
            . . . . . . . . . . . .
            . . . . . . . . . . . .
            . . . . . . . . . . . .
            . . . . . . . . . . . .
            . . . . . . . . . . . .
            `
    } else {
        return img`
            . . . . 1 . . . . . . .
            . . . 1 1 1 . . . . . .
            . . 1 1 1 1 1 . . . . .
            . 1 1 1 1 1 1 1 . . . .
            . . 1 1 1 1 1 . . . . .
            . . . 1 1 1 . . . . . .
            . . . . 1 . . . . . . .
            . . . . . . . . . . . .
            . . . . . . . . . . . .
            . . . . . . . . . . . .
            . . . . . . . . . . . .
            . . . . . . . . . . . .
            `
    }
}

function bladeImageDown(frame: number): Image {
    if (frame == 0) {
        return img`
            . . . . . . . . . . . .
            . . . . . . . . . . . .
            . . . . . . . . . . . .
            . . . . . 1 . . . . . .
            . . . . 1 1 1 . . . . .
            . . . 1 1 1 1 1 . . . .
            . . . . 1 1 1 . . . . .
            . . . . . 1 . . . . . .
            . . . . . . . . . . . .
            . . . . . . . . . . . .
            . . . . . . . . . . . .
            . . . . . . . . . . . .
            `
    } else if (frame == 1) {
        return img`
            . . . . . . . . . . . .
            . . . . . . . . . . . .
            . . . . . 1 . . . . . .
            . . . . 1 1 1 . . . . .
            . . . 1 1 1 1 1 . . . .
            . . 1 1 1 1 1 1 1 . . .
            . . . 1 1 1 1 1 . . . .
            . . . . 1 1 1 . . . . .
            . . . . . 1 . . . . . .
            . . . . . . . . . . . .
            . . . . . . . . . . . .
            . . . . . . . . . . . .
            `
    } else {
        return img`
            . . . . . . . . . . . .
            . . . . . 1 . . . . . .
            . . . . 1 1 1 . . . . .
            . . . 1 1 1 1 1 . . . .
            . . 1 1 1 1 1 1 1 . . .
            . 1 1 1 1 1 1 1 1 1 . .
            . . 1 1 1 1 1 1 1 . . .
            . . . 1 1 1 1 1 . . . .
            . . . . 1 1 1 . . . . .
            . . . . . 1 . . . . . .
            . . . . . . . . . . . .
            . . . . . . . . . . . .
            `
    }
}

// dirDx returns -1, 0, or 1 for horizontal offset from a direction number.
function dirDx(dir: number): number {
    if (dir == DirLeft) {
        return -1
    } else if (dir == DirRight) {
        return 1
    }
    return 0
}

// dirDy returns -1, 0, or 1 for vertical offset from a direction number.
function dirDy(dir: number): number {
    if (dir == DirUp) {
        return -1
    } else if (dir == DirDown) {
        return 1
    }
    return 0
}

// bladeFrameImage picks the correct 3-frame swing art for the swing facing (dir 0–3).
function bladeFrameImage(dir: number, frame: number): Image {
    let f = frame % 3
    if (dir == DirLeft) {
        return bladeImageLeft(f)
    } else if (dir == DirRight) {
        return bladeImageRight(f)
    } else if (dir == DirUp) {
        return bladeImageUp(f)
    } else {
        return bladeImageDown(f)
    }
}

// swingHitPoint returns world pixel for hit detection this swing frame.
function swingHitPoint(dir: number, frame: number): { x: number; y: number } {
    let step = frame + 1
    let dist = 14 + step * 10
    return { x: mySprite.x + dirDx(dir) * dist, y: mySprite.y + dirDy(dir) * dist }
}

// damageEnemyWithSword applies exactly SWORD_DAMAGE to one enemy (once per swing).
function damageEnemyWithSword(e: Sprite) {
    if (spriteReadNum(e, "lastSwing", -1) == swingSerial) {
        return
    }
    spriteWriteNum(e, "lastSwing", swingSerial)
    let hp = spriteReadNum(e, "hp", 1)
    if (hp <= 0) {
        hp = 1
    }
    hp -= SWORD_DAMAGE
    if (hp <= 0) {
        e.destroy()
    } else {
        spriteWriteNum(e, "hp", hp)
    }
}

// applySwordHits damages enemies (HP) and clears bullets in the swing arc.
function applySwordHits(dir: number, frame: number) {
    let p = swingHitPoint(dir, frame)
    let reach = 26
    for (let b of sprites.allOfKind(KindBullet)) {
        let ddx = b.x - p.x
        let ddy = b.y - p.y
        if (ddx * ddx + ddy * ddy <= reach * reach) {
            b.destroy()
        }
    }
    for (let e of sprites.allOfKind(KindEnemy)) {
        let ddx = e.x - p.x
        let ddy = e.y - p.y
        if (ddx * ddx + ddy * ddy <= reach * reach) {
            damageEnemyWithSword(e)
        }
    }
}

// nudgeEnemyAway pushes an enemy slightly away from the player (used when player takes damage).
function nudgeEnemyAway(enemy: Sprite) {
    let dx = enemy.x - mySprite.x
    let dy = enemy.y - mySprite.y
    let mag = Math.sqrt(dx * dx + dy * dy)
    if (mag < 0.001) {
        mag = 1
    }
    let push = 14
    enemy.x += (dx / mag) * push
    enemy.y += (dy / mag) * push
}

// paintInteriorForRoom sets inner floor tiles; skips interior walls so they stay solid.
function paintInteriorForRoom(rx: number, ry: number) {
    let useWhite = combatGrid[ry][rx] == 2
    for (let col = 1; col <= roomWidth - 2; col++) {
        for (let row = 1; row <= roomHeight - 2; row++) {
            let loc = tiles.getTileLocation(col, row)
            if (tiles.tileAtLocationIsWall(loc)) {
                continue
            }
            if (useWhite) {
                tiles.setTileAt(loc, whiteFloor)
            } else {
                tiles.setTileAt(loc, assets.tile`myTile2`)
            }
            tiles.setWallAt(loc, false)
        }
    }
}

// captureInteriorWallsToSave remembers interior wall tiles for this world room.
function captureInteriorWallsToSave(rx: number, ry: number) {
    let cells: { col: number, row: number }[] = []
    for (let col = 1; col <= roomWidth - 2; col++) {
        for (let row = 1; row <= roomHeight - 2; row++) {
            let loc = tiles.getTileLocation(col, row)
            if (tiles.tileAtLocationIsWall(loc)) {
                cells.push({ col: col, row: row })
            }
        }
    }
    roomWallSaved[ry][rx] = cells
}

// restoreSavedRoomWalls re-builds saved interior walls after createRoom repaints the floor.
function restoreSavedRoomWalls(rx: number, ry: number) {
    let cells = roomWallSaved[ry][rx]
    for (let i = 0; i < cells.length; i++) {
        setInteriorWallAt(cells[i].col, cells[i].row)
    }
}

// markCombatRoomCleared turns this world cell into a cleared (white) room and repaints the floor.
function markCombatRoomCleared() {
    combatGrid[roomY][roomX] = 2
    paintInteriorForRoom(roomX, roomY)
    captureInteriorWallsToSave(roomX, roomY)
}

function clearRoomSprites() {
    ignoreEnemyDestroys = true
    roomEnemyCount = 0
    for (let s of sprites.allOfKind(KindEnemy)) {
        s.destroy()
    }
    for (let s of sprites.allOfKind(KindBullet)) {
        s.destroy()
    }
    for (let s of sprites.allOfKind(KindGoal)) {
        s.destroy()
    }
    ignoreEnemyDestroys = false
}

function closeCombatDoors(hasUp: boolean, hasDown: boolean, hasLeft: boolean, hasRight: boolean) {
    if (hasDown) {
        for (let c = 9; c <= 10; c++) {
            let loc = tiles.getTileLocation(c, 14)
            tiles.setTileAt(loc, assets.tile`myTile0`)
            tiles.setWallAt(loc, true)
        }
    }
    if (hasLeft) {
        for (let r = 6; r <= 8; r++) {
            let loc = tiles.getTileLocation(0, r)
            tiles.setTileAt(loc, assets.tile`myTile0`)
            tiles.setWallAt(loc, true)
        }
    }
    if (hasRight) {
        for (let r = 6; r <= 8; r++) {
            let loc = tiles.getTileLocation(19, r)
            tiles.setTileAt(loc, assets.tile`myTile0`)
            tiles.setWallAt(loc, true)
        }
    }
    if (hasUp) {
        for (let c = 9; c <= 10; c++) {
            let loc = tiles.getTileLocation(c, 0)
            tiles.setTileAt(loc, assets.tile`myTile0`)
            tiles.setWallAt(loc, true)
        }
    }
}

function reopenCombatDoors() {
    for (let c = 9; c <= 10; c++) {
        SetGate(c, 0, savedHasUp, savedHasDown, savedHasLeft, savedHasRight)
        SetGate(c, 14, savedHasUp, savedHasDown, savedHasLeft, savedHasRight)
    }
    for (let r = 6; r <= 8; r++) {
        SetGate(0, r, savedHasUp, savedHasDown, savedHasLeft, savedHasRight)
        SetGate(19, r, savedHasUp, savedHasDown, savedHasLeft, savedHasRight)
    }
}

// enemyImageForType returns the sprite art for each enemy archetype.
function enemyImageForType(typ: number): Image {
    if (typ == EnemyTypeTank) {
        return img`
            . . . . . . . . 
            . . 4 4 4 4 . . 
            . 4 4 4 4 4 4 . 
            . 4 4 4 4 4 4 . 
            . 4 4 4 4 4 4 . 
            . 4 4 4 4 4 4 . 
            . . 4 4 4 4 . . 
            . . . . . . . . 
            `
    } else if (typ == EnemyTypeTurret) {
        return img`
            . . . . . . . . 
            . . 7 7 7 7 . . 
            . 7 7 7 7 7 7 . 
            . 7 7 7 7 7 7 . 
            . 7 7 7 7 7 7 . 
            . 7 7 7 7 7 7 . 
            . . 7 7 7 7 . . 
            . . . . . . . . 
            `
    } else {
        return img`
            . . . . . . . . 
            . . 2 2 2 2 . . 
            . 2 2 2 2 2 2 . 
            . 2 2 2 2 2 2 . 
            . 2 2 2 2 2 2 . 
            . 2 2 2 2 2 2 . 
            . . 2 2 2 2 . . 
            . . . . . . . . 
            `
    }
}

// spawnEnemyAtType creates one enemy with HP/type data on a free tile.
function spawnEnemyAtType(col: number, row: number, typ: number): boolean {
    let loc = tiles.getTileLocation(col, row)
    if (tiles.tileAtLocationIsWall(loc)) {
        return false
    }
    let e = sprites.create(enemyImageForType(typ), KindEnemy)
    spriteWriteNum(e, "type", typ)
    if (typ == EnemyTypeTank) {
        spriteWriteNum(e, "hp", TANK_HP)
    } else if (typ == EnemyTypeTurret) {
        spriteWriteNum(e, "hp", SHOOTER_HP)
        spriteWriteNum(e, "cd", SHOOTER_FIRE_FRAMES - 30)
        spriteWriteNum(e, "wcd", 0)
        spriteWriteNum(e, "wdir", randint(0, 3))
    } else {
        spriteWriteNum(e, "hp", 1)
    }
    tiles.placeOnTile(e, loc)
    roomEnemyCount++
    return true
}

// spawnBullet creates one projectile; Ghost so it passes through walls (player overlap still damages).
function spawnBullet(x: number, y: number, vx: number, vy: number) {
    let b = sprites.create(img`
        . . . . . . . .
        . . . 5 5 . . .
        . . 5 5 5 5 . .
        . . 5 5 5 5 . .
        . . . 5 5 . . .
        . . . . . . . .
        . . . . . . . .
        . . . . . . . .
        `, KindBullet)
    b.setFlag(SpriteFlag.Ghost, true)
    let m = Math.sqrt(vx * vx + vy * vy)
    if (m < 1) {
        m = 1
    }
    let spawnOff = 12
    b.x = x + (vx / m) * spawnOff
    b.y = y + (vy / m) * spawnOff
    b.vx = vx
    b.vy = vy
    b.lifespan = 3500
}

// fireShotgunBurst fires 3 pellets in a spread toward the player (every 3 seconds).
function fireShotgunBurst(from: Sprite) {
    let dx = mySprite.x - from.x
    let dy = mySprite.y - from.y
    let m = Math.sqrt(dx * dx + dy * dy)
    if (m < 1) {
        m = 1
    }
    let bx = dx / m
    let by = dy / m
    let px = -by
    let py = bx
    let sp = 80
    let spreads = [-0.4, 0, 0.4]
    for (let i = 0; i < 3; i++) {
        let off = spreads[i]
        let sx = bx + px * off
        let sy = by + py * off
        let sm = Math.sqrt(sx * sx + sy * sy)
        if (sm < 0.001) {
            sm = 1
        }
        spawnBullet(from.x, from.y, (sx / sm) * sp, (sy / sm) * sp)
    }
}

// updateShooterEnemy moves a shooter randomly and fires a 3-pellet burst on cooldown.
function updateShooterEnemy(e: Sprite) {
    let cd = spriteReadNum(e, "cd", 0) + 1
    spriteWriteNum(e, "cd", cd)
    if (cd >= SHOOTER_FIRE_FRAMES) {
        spriteWriteNum(e, "cd", 0)
        fireShotgunBurst(e)
    }
    let wcd = spriteReadNum(e, "wcd", 0) + 1
    spriteWriteNum(e, "wcd", wcd)
    if (wcd >= SHOOTER_WANDER_FRAMES) {
        spriteWriteNum(e, "wcd", 0)
        spriteWriteNum(e, "wdir", randint(0, 4))
    }
    let wdir = spriteReadNum(e, "wdir", DirRight)
    let ws = 14
    if (wdir == DirRight) {
        e.vx = ws
        e.vy = 0
    } else if (wdir == DirLeft) {
        e.vx = -ws
        e.vy = 0
    } else if (wdir == DirDown) {
        e.vx = 0
        e.vy = ws
    } else if (wdir == DirUp) {
        e.vx = 0
        e.vy = -ws
    } else {
        e.vx = 0
        e.vy = 0
    }
}

// collectEnemySpawnMarksAfterLoad reads enemySpawnMark tiles from level2 before the procedural room pass overwrites them.
function collectEnemySpawnMarksAfterLoad(): { col: number, row: number }[] {
    let out: { col: number, row: number }[] = []
    for (let col = 1; col <= roomWidth - 2; col++) {
        for (let row = 1; row <= roomHeight - 2; row++) {
            let loc = tiles.getTileLocation(col, row)
            if (tiles.tileAtLocationEquals(loc, enemySpawnMark)) {
                out.push({ col: col, row: row })
            }
        }
    }
    return out
}

// collectInteriorWallsFromLoad reads myTile0 placed inside level2 (before createRoom overwrites the map).
function collectInteriorWallsFromLoad(): { col: number, row: number }[] {
    let out: { col: number, row: number }[] = []
    for (let col = 1; col <= roomWidth - 2; col++) {
        for (let row = 1; row <= roomHeight - 2; row++) {
            let loc = tiles.getTileLocation(col, row)
            if (tiles.tileAtLocationEquals(loc, assets.tile`myTile0`)) {
                out.push({ col: col, row: row })
            }
        }
    }
    return out
}

// setInteriorWallAt paints one interior obstacle using the same tile as the room border (always visible).
function setInteriorWallAt(col: number, row: number) {
    let loc = tiles.getTileLocation(col, row)
    tiles.setTileAt(loc, assets.tile`myTile0`)
    tiles.setWallAt(loc, true)
}

// placeInteriorWallCell sets a wall if the cell is valid and not excluded.
function placeInteriorWallCell(col: number, row: number, excluded: { col: number, row: number }[]): boolean {
    if (col < 1 || col > roomWidth - 2 || row < 1 || row > roomHeight - 2) {
        return false
    }
    if (isCellExcludedFromRandomWalls(col, row, excluded)) {
        return false
    }
    setInteriorWallAt(col, row)
    return true
}

// restoreMapInteriorWalls re-applies walls you painted on tilemap level2.
function restoreMapInteriorWalls(cells: { col: number, row: number }[], excluded: { col: number, row: number }[]) {
    for (let i = 0; i < cells.length; i++) {
        placeInteriorWallCell(cells[i].col, cells[i].row, excluded)
    }
}

// isBadRandomWallSpot skips door lanes and spawn tiles for random wall placement.
function isBadRandomWallSpot(col: number, row: number, excluded: { col: number, row: number }[]): boolean {
    if (isCellExcludedFromRandomWalls(col, row, excluded)) {
        return true
    }
    if ((col == 9 || col == 10) && (row <= 2 || row >= 12)) {
        return true
    }
    if ((row == 6 || row == 7 || row == 8) && (col <= 2 || col >= 17)) {
        return true
    }
    return false
}

// tryPlaceRandomWallCell places one wall tile and reverts if the room becomes unreachable.
function tryPlaceRandomWallCell(col: number, row: number, floorTile: Image, excluded: { col: number, row: number }[]): boolean {
    if (isBadRandomWallSpot(col, row, excluded)) {
        return false
    }
    let loc = tiles.getTileLocation(col, row)
    if (tiles.tileAtLocationIsWall(loc)) {
        return false
    }
    setInteriorWallAt(col, row)
    if (interiorConnectivityOk()) {
        return true
    }
    tiles.setTileAt(loc, floorTile)
    tiles.setWallAt(loc, false)
    return false
}

// randomClusterOffsets returns a small random cover shape (0=2×2, 1=bar3, 2=L).
function randomClusterOffsets(kind: number): { dc: number, dr: number }[] {
    if (kind == 0) {
        return [{ dc: 0, dr: 0 }, { dc: 1, dr: 0 }, { dc: 0, dr: 1 }, { dc: 1, dr: 1 }]
    } else if (kind == 1) {
        if (Math.percentChance(50)) {
            return [{ dc: 0, dr: 0 }, { dc: 1, dr: 0 }, { dc: 2, dr: 0 }]
        } else {
            return [{ dc: 0, dr: 0 }, { dc: 0, dr: 1 }, { dc: 0, dr: 2 }]
        }
    } else {
        return [{ dc: 0, dr: 0 }, { dc: 1, dr: 0 }, { dc: 0, dr: 1 }]
    }
}

// tryPlaceRandomWallCluster places a random 2–4 tile cover cluster if connectivity stays valid.
function tryPlaceRandomWallCluster(anchorCol: number, anchorRow: number, floorTile: Image, excluded: { col: number, row: number }[]): boolean {
    let offs = randomClusterOffsets(randint(0, 2))
    let cols: number[] = []
    let rows: number[] = []
    for (let i = 0; i < offs.length; i++) {
        let col = anchorCol + offs[i].dc
        let row = anchorRow + offs[i].dr
        if (col < 1 || col > roomWidth - 2 || row < 1 || row > roomHeight - 2) {
            return false
        }
        if (isBadRandomWallSpot(col, row, excluded)) {
            return false
        }
        if (tiles.tileAtLocationIsWall(tiles.getTileLocation(col, row))) {
            return false
        }
        cols.push(col)
        rows.push(row)
    }
    for (let j = 0; j < cols.length; j++) {
        setInteriorWallAt(cols[j], rows[j])
    }
    if (interiorConnectivityOk()) {
        return true
    }
    for (let j = 0; j < cols.length; j++) {
        let loc = tiles.getTileLocation(cols[j], rows[j])
        tiles.setTileAt(loc, floorTile)
        tiles.setWallAt(loc, false)
    }
    return false
}

// addRandomCombatWalls scatters random pillars and small clusters each combat room.
function addRandomCombatWalls(excluded: { col: number, row: number }[], floorTile: Image) {
    let wallTarget = randint(10, 18)
    let placed = 0
    let tries = 0
    while (placed < wallTarget && tries < 350) {
        tries++
        let col = randint(3, 16)
        let row = randint(3, 11)
        if (tryPlaceRandomWallCell(col, row, floorTile, excluded)) {
            placed++
        }
    }
    let clusterTarget = randint(2, 5)
    let clusterDone = 0
    tries = 0
    while (clusterDone < clusterTarget && tries < 120) {
        tries++
        let col = randint(3, 15)
        let row = randint(3, 10)
        if (tryPlaceRandomWallCluster(col, row, floorTile, excluded)) {
            clusterDone++
        }
    }
}

// placeCombatRoomWalls restores editor walls then adds random interior cover (myTile0).
function placeCombatRoomWalls(mapWalls: { col: number, row: number }[], excluded: { col: number, row: number }[], rx: number, ry: number) {
    let floorTile = combatGrid[ry][rx] == 2 ? whiteFloor : assets.tile`myTile2`
    restoreMapInteriorWalls(mapWalls, excluded)
    addRandomCombatWalls(excluded, floorTile)
}

// countInteriorNonWallTiles counts inner room cells that are not wall-collidable.
function countInteriorNonWallTiles(): number {
    let n = 0
    for (let col = 1; col <= roomWidth - 2; col++) {
        for (let row = 1; row <= roomHeight - 2; row++) {
            if (!tiles.tileAtLocationIsWall(tiles.getTileLocation(col, row))) {
                n++
            }
        }
    }
    return n
}

// interiorReachableCountFrom returns how many inner non-wall cells are reachable from the start by 4-neighbor BFS.
function interiorReachableCountFrom(startCol: number, startRow: number): number {
    if (startCol < 1 || startCol > roomWidth - 2 || startRow < 1 || startRow > roomHeight - 2) {
        return 0
    }
    let loc0 = tiles.getTileLocation(startCol, startRow)
    if (tiles.tileAtLocationIsWall(loc0)) {
        return 0
    }
    let visited: number[][] = []
    for (let i = 0; i < roomWidth; i++) {
        let vr: number[] = []
        for (let j = 0; j < roomHeight; j++) {
            vr.push(0)
        }
        visited.push(vr)
    }
    let qCol: number[] = []
    let qRow: number[] = []
    qCol.push(startCol)
    qRow.push(startRow)
    visited[startCol][startRow] = 1
    let qi = 0
    let reachable = 0
    while (qi < qCol.length) {
        let c = qCol[qi]
        let r = qRow[qi]
        qi++
        reachable++
        let nbs = [[1, 0], [-1, 0], [0, 1], [0, -1]]
        for (let k = 0; k < nbs.length; k++) {
            let nc = c + nbs[k][0]
            let nr = r + nbs[k][1]
            if (nc < 1 || nc > roomWidth - 2 || nr < 1 || nr > roomHeight - 2) {
                continue
            }
            if (visited[nc][nr] != 0) {
                continue
            }
            let nloc = tiles.getTileLocation(nc, nr)
            if (tiles.tileAtLocationIsWall(nloc)) {
                continue
            }
            visited[nc][nr] = 1
            qCol.push(nc)
            qRow.push(nr)
        }
    }
    return reachable
}

// interiorConnectivityOk is true when every inner non-wall tile is reachable from any other (single connected region).
function interiorConnectivityOk(): boolean {
    let total = countInteriorNonWallTiles()
    if (total == 0) {
        return true
    }
    let startC = -1
    let startR = -1
    for (let row = 1; row <= roomHeight - 2; row++) {
        for (let col = 1; col <= roomWidth - 2; col++) {
            if (!tiles.tileAtLocationIsWall(tiles.getTileLocation(col, row))) {
                startC = col
                startR = row
                break
            }
        }
        if (startC >= 0) {
            break
        }
    }
    if (startC < 0) {
        return true
    }
    return interiorReachableCountFrom(startC, startR) == total
}

// isCellExcludedFromRandomWalls marks cells that must stay walkable for spawns or the default stand tile.
function isCellExcludedFromRandomWalls(col: number, row: number, excluded: { col: number, row: number }[]): boolean {
    if (col == 10 && row == 7) {
        return true
    }
    for (let p of excluded) {
        if (p.col == col && p.row == row) {
            return true
        }
    }
    return false
}

// shuffleSpawnList returns a shuffled copy of spawn mark positions.
function shuffleSpawnList(marks: { col: number, row: number }[]): { col: number, row: number }[] {
    let a: { col: number, row: number }[] = []
    for (let k = 0; k < marks.length; k++) {
        a.push({ col: marks[k].col, row: marks[k].row })
    }
    for (let i = a.length - 1; i >= 1; i--) {
        let j = randint(0, i)
        let t = a[i]
        a[i] = a[j]
        a[j] = t
    }
    return a
}

// pickRandomEnemyType returns a weighted random enemy archetype for spawning.
function pickRandomEnemyType(): number {
    let r = randint(0, 99)
    if (r < 18) {
        return EnemyTypeTank
    } else if (r < 36) {
        return EnemyTypeTurret
    }
    return EnemyTypeNormal
}

function spawnEnemiesInRoom(count: number, marks: { col: number, row: number }[]) {
    roomEnemyCount = 0
    if (marks.length > 0) {
        let sh = shuffleSpawnList(marks)
        let onMarks = count
        if (onMarks > sh.length) {
            onMarks = sh.length
        }
        for (let i = 0; i < onMarks; i++) {
            spawnEnemyAtType(sh[i].col, sh[i].row, pickRandomEnemyType())
        }
    }
    let attempts = 0
    while (roomEnemyCount < count && attempts < 400) {
        attempts++
        let col = randint(2, 17)
        let row = randint(2, 12)
        spawnEnemyAtType(col, row, pickRandomEnemyType())
    }
}

// beginSwing starts a 3-frame directional sword swing (visual + manual hits).
function beginSwing() {
    if (swordCooldown > 0) {
        return
    }
    swordCooldown = 10
    swingSerial++
    swingPhase = 3
    swingFaceDir = faceDir
    if (swingFaceDir < DirRight || swingFaceDir > DirUp) {
        swingFaceDir = DirRight
    }
    swingVis.setFlag(SpriteFlag.Invisible, false)
}

function createRoom(rx: number, ry: number) {
    visitedGrid[ry][rx] = 1
    clearRoomSprites()
    roomCombatActive = false
    tiles.loadMap(tiles.createSmallMap(tilemap`level2`))
    let markedSpawns = collectEnemySpawnMarksAfterLoad()
    let mapWalls = collectInteriorWallsFromLoad()

    let hasUp = ry > 0 && worldGrid[ry - 1][rx] == 1
    let hasDown = ry < worldSize - 1 && worldGrid[ry + 1][rx] == 1
    let hasLeft = rx > 0 && worldGrid[ry][rx - 1] == 1
    let hasRight = rx < worldSize - 1 && worldGrid[ry][rx + 1] == 1

    savedHasUp = hasUp
    savedHasDown = hasDown
    savedHasLeft = hasLeft
    savedHasRight = hasRight

    for (let col = 0; col < roomWidth; col++) {
        for (let row = 0; row < roomHeight; row++) {
            tiles.setTileAt(tiles.getTileLocation(col, row), assets.tile`myTile2`)

            if (col == 0 || row == 0 || col == roomWidth - 1 || row == roomHeight - 1) {
                tiles.setTileAt(tiles.getTileLocation(col, row), assets.tile`myTile0`)
                tiles.setWallAt(tiles.getTileLocation(col, row), true)
            }
            SetGate(col, row, hasUp, hasDown, hasLeft, hasRight)
        }
    }

    paintInteriorForRoom(rx, ry)

    if (combatGrid[ry][rx] == 2) {
        restoreSavedRoomWalls(rx, ry)
    }

    if (rx == endRoomX && ry == endRoomY) {
        let goal = sprites.create(img`
            . . . . . . . . 
            . . . 5 5 . . . 
            . . 5 5 5 5 . . 
            . 5 5 5 5 5 5 . 
            . 5 5 5 5 5 5 . 
            . . 5 5 5 5 . . 
            . . . 5 5 . . . 
            . . . . . . . . 
            `, KindGoal)
        tiles.placeOnTile(goal, tiles.getTileLocation(10, 7))
    } else if (combatGrid[ry][rx] == 1) {
        placeCombatRoomWalls(mapWalls, markedSpawns, rx, ry)
        captureInteriorWallsToSave(rx, ry)
        closeCombatDoors(hasUp, hasDown, hasLeft, hasRight)
        roomCombatActive = true
        spawnEnemiesInRoom(randint(3, 5), markedSpawns)
        if (roomEnemyCount == 0) {
            roomCombatActive = false
            reopenCombatDoors()
        }
    }

    drawMinimap()
}

function SetGate(col: number, row: number, up: boolean, down: boolean, left: boolean, right: boolean) {
    if (down && col >= 9 && col <= 10 && row == 14) {
        tiles.setTileAt(tiles.getTileLocation(col, row), assets.tile`myTile`)
        tiles.setWallAt(tiles.getTileLocation(col, row), false)
    }
    if (left && col == 0 && row >= 6 && row <= 8) {
        tiles.setTileAt(tiles.getTileLocation(col, row), assets.tile`myTile`)
        tiles.setWallAt(tiles.getTileLocation(col, row), false)
    }
    if (right && col == 19 && row >= 6 && row <= 8) {
        tiles.setTileAt(tiles.getTileLocation(col, row), assets.tile`myTile`)
        tiles.setWallAt(tiles.getTileLocation(col, row), false)
    }
    if (up && col >= 9 && col <= 10 && row == 0) {
        tiles.setTileAt(tiles.getTileLocation(col, row), assets.tile`myTile`)
        tiles.setWallAt(tiles.getTileLocation(col, row), false)
    }
}

function drawMinimap() {
    if (minimap) {
        minimap.destroy()
    }

    let mapImg = image.create(worldSize * 2, worldSize * 2)
    mapImg.fill(15)

    for (let y = 0; y < worldSize; y++) {
        for (let x = 0; x < worldSize; x++) {
            if (worldGrid[y][x] == 1) {
                let px = x * 2
                let py = y * 2
                if (visitedGrid[y][x] != 1) {
                    continue
                }
                if (x == roomX && y == roomY) {
                    mapImg.setPixel(px, py, 9)
                } else if (x == endRoomX && y == endRoomY) {
                    mapImg.setPixel(px, py, 5)
                } else if (x == startX && y == startY) {
                    mapImg.setPixel(px, py, 2)
                } else if (combatGrid[y][x] == 1) {
                    mapImg.setPixel(px, py, 4)
                } else if (combatGrid[y][x] == 2) {
                    mapImg.setPixel(px, py, 1)
                } else {
                    mapImg.setPixel(px, py, 1)
                }
            }
        }
    }

    minimap = sprites.create(mapImg, SpriteKind.Food)
    minimap.setFlag(SpriteFlag.RelativeToCamera, true)
    minimap.setFlag(SpriteFlag.Ghost, true)
    minimap.top = 4
    minimap.left = screen.width - minimap.width - 4
}

scene.onOverlapTile(SpriteKind.Player, assets.tile`myTile`, function (sprite, location) {
    if (location.row == 0) {
        roomY -= 1
        createRoom(roomX, roomY)
        tiles.placeOnTile(mySprite, tiles.getTileLocation(9, 13))
    } else if (location.row == 14) {
        roomY += 1
        createRoom(roomX, roomY)
        tiles.placeOnTile(mySprite, tiles.getTileLocation(9, 1))
    } else if (location.column == 0) {
        roomX -= 1
        createRoom(roomX, roomY)
        tiles.placeOnTile(mySprite, tiles.getTileLocation(18, 7))
    } else if (location.column == 19) {
        roomX += 1
        createRoom(roomX, roomY)
        tiles.placeOnTile(mySprite, tiles.getTileLocation(1, 7))
    }
})

sprites.onOverlap(SpriteKind.Player, KindEnemy, function (player, enemy) {
    if (playerIFrames > 0) {
        return
    }
    playerIFrames = 40
    info.changeLifeBy(-1)
    nudgeEnemyAway(enemy)
})

sprites.onOverlap(SpriteKind.Player, KindBullet, function (player, bullet) {
    if (playerIFrames > 0) {
        bullet.destroy()
        return
    }
    playerIFrames = 40
    info.changeLifeBy(-1)
    bullet.destroy()
})

sprites.onOverlap(SpriteKind.Player, KindGoal, function (player, goal) {
    goal.destroy()
    game.splash("過關！")
    game.over(true)
})

sprites.onDestroyed(KindEnemy, function (sprite) {
    if (ignoreEnemyDestroys) {
        return
    }
    roomEnemyCount--
    if (roomCombatActive && roomEnemyCount <= 0) {
        roomCombatActive = false
        reopenCombatDoors()
        markCombatRoomCleared()
        drawMinimap()
    }
})

game.onUpdate(function () {
    if (swordCooldown > 0) {
        swordCooldown--
    }
    if (playerIFrames > 0) {
        playerIFrames--
    }

    if (controller.left.isPressed()) {
        faceDir = DirLeft
    } else if (controller.right.isPressed()) {
        faceDir = DirRight
    } else if (controller.up.isPressed()) {
        faceDir = DirUp
    } else if (controller.down.isPressed()) {
        faceDir = DirDown
    }

    if (swingPhase > 0) {
        let frameIndex = 3 - swingPhase
        let p = swingHitPoint(swingFaceDir, frameIndex)
        swingVis.setImage(bladeFrameImage(swingFaceDir, frameIndex))
        swingVis.x = p.x
        swingVis.y = p.y
        applySwordHits(swingFaceDir, frameIndex)
        swingPhase--
        if (swingPhase == 0) {
            swingVis.setFlag(SpriteFlag.Invisible, true)
        }
    }

    for (let e of sprites.allOfKind(KindEnemy)) {
        let typ = spriteReadNum(e, "type", 0)
        if (typ == EnemyTypeTurret) {
            updateShooterEnemy(e)
        } else {
            let speed = 25
            if (typ == EnemyTypeTank) {
                speed = 16
            }
            if (e.x < mySprite.x - 2) {
                e.vx = speed
            } else if (e.x > mySprite.x + 2) {
                e.vx = -speed
            } else {
                e.vx = 0
            }
            if (e.y < mySprite.y - 2) {
                e.vy = speed
            } else if (e.y > mySprite.y + 2) {
                e.vy = -speed
            } else {
                e.vy = 0
            }
        }
    }
})

controller.A.onEvent(ControllerButtonEvent.Pressed, function () {
    beginSwing()
})

info.setLife(5)
mySprite = sprites.create(img`
    . . . . . . . . 
    . . 1 1 1 1 . . 
    . 1 1 1 1 1 1 . 
    . 1 1 1 1 1 1 . 
    . 1 1 1 1 1 1 . 
    . 1 1 1 1 1 1 . 
    . . 1 1 1 1 . . 
    . . . . . . . . 
    `, SpriteKind.Player)
controller.moveSprite(mySprite)

swingVis = sprites.create(bladeImageRight(0), KindBladeVis)
swingVis.setFlag(SpriteFlag.Ghost, true)
swingVis.setFlag(SpriteFlag.Invisible, true)
swingVis.setFlag(SpriteFlag.DestroyOnWall, false)
swingVis.z = 200

createRoom(roomX, roomY)
tiles.placeOnTile(mySprite, tiles.getTileLocation(10, 7))
