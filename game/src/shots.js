// Screenshot staging: ?shot=cover|cart|map|night places the courier, the
// camera and the quest in a composed moment of real gameplay, so the entry's
// screenshots are honest renders of the game's own code at its best angles.
// Normal play never passes a shot parameter and never sees this file act.

export function applyShot(state, shot) {
  const player = state.player;
  if (shot === 'cover') {
    // Morning on the Ember Road below the mill: the courier and the waiting
    // sail-cart in the foreground, Old Saffron Mill ahead, route dotted on.
    state.screen = 'play';
    player.x = 1235;
    player.y = 985;
    player.facing = 1;
    player.angle = -0.65;
    state.cart.x = 1135;
    state.cart.y = 1055;
    state.cart.angle = -0.55;
    state.questIndex = 0;
    state.questStep = 1;
    state.dayPhase = 0.2;
    state.camera.zoom = 0.8;
    state.camera.camX = 1270;
    state.camera.camY = 905;
    state.currentPlace = 'Old Saffron Mill';
    state.discovered.add('town');
    state.discovered.add('windmill');
  } else if (shot === 'cart') {
    // Driving the flour south out of Emberwick in the golden hour, sail full.
    state.screen = 'play';
    player.mounted = true;
    player.coins = 75;
    player.level = 2;
    player.shards = 5;
    state.cart.x = 955;
    state.cart.y = 1660;
    state.cart.angle = 1.32;
    state.cart.speed = 430;
    player.x = state.cart.x;
    player.y = state.cart.y;
    player.angle = state.cart.angle;
    state.questIndex = 2;
    state.questStep = 1;
    state.dayPhase = 0.43;
    state.camera.zoom = 0.86;
    state.camera.camX = 955;
    state.camera.camY = 1590;
    state.currentPlace = 'The Ember Road';
    state.discovered.add('town');
    state.discovered.add('windmill');
    state.discovered.add('forest');
  } else if (shot === 'map') {
    // The parchment map mid-route, most of the vale discovered, the dotted
    // courier line running east to the Astronomer Tower beacon.
    state.screen = 'play';
    player.x = 1420;
    player.y = 880;
    state.cart.x = 1330;
    state.cart.y = 930;
    state.questIndex = 3;
    state.questStep = 1;
    state.dayPhase = 0.22;
    state.showMap = true;
    state.currentPlace = 'Old Saffron Mill';
    for (const id of ['town', 'windmill', 'forest', 'harbor', 'lighthouse',
      'lake', 'shrine', 'ruins', 'cave', 'tower']) {
      state.discovered.add(id);
    }
    state.beaconsLit.add('lighthouse');
  } else if (shot === 'night') {
    // Lantern hours at the Sunken Choir: pillars, ember sprites, the cart
    // parked on the east road and the courier's lantern holding the dark.
    state.screen = 'play';
    player.x = 2230;
    player.y = 1775;
    player.facing = 1;
    player.angle = -0.45;
    player.level = 4;
    player.coins = 210;
    player.postcards = 7;
    player.shards = 5;
    state.cart.x = 2055;
    state.cart.y = 1765;
    state.cart.angle = -0.35;
    state.questIndex = 4;
    state.questStep = 0;
    state.questProgress = 3;
    state.dayPhase = 0.78;
    state.camera.zoom = 0.92;
    state.camera.camX = 2245;
    state.camera.camY = 1615;
    state.currentPlace = 'Sunken Choir Ruins';
    for (const id of ['town', 'windmill', 'forest', 'harbor', 'lighthouse',
      'lake', 'shrine', 'ruins', 'cave']) {
      state.discovered.add(id);
    }
    state.beaconsLit.add('lighthouse');
    state.beaconsLit.add('tower');
  }
  state.refreshObjective();
  state.updateDaylight();
}
