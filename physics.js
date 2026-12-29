export function checkWallCollision(px, py, pw, ph, solid) {
    const footClearance = 0.15;
    const playerBottom = py;
    const playerTop = py + ph;

    const overlapY = (playerBottom + footClearance < solid.top) && (playerTop > solid.bottom);
    const overlapX = (px + pw / 2 > solid.left) && (px - pw / 2 < solid.right);

    return overlapX && overlapY;
}