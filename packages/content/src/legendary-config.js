// World units and authoritative simulation ticks. Shared by both renderers.
export const LEGENDARY = Object.freeze({
  hold:720, interval:1500, limit:4, warning:300, ground:1080, finalWarning:180,
  chances:Object.freeze([.10,.25,.40,.55,.70,.85]),
  gauntlet:Object.freeze({ticks:420, charges:3, windup:15, travel:20, step:33, range:660,
    interval:72, damage:140, stun:36, force:42, shield:100, speed:1.30}),
  hourglass:Object.freeze({ticks:300}),
  shinra:Object.freeze({ticks:180, range:700, pullRadius:990, blastRadius:675, diameter:592.8,
    pullStart:24, crack:168, pull:2, damage:100}),
  giant:Object.freeze({ticks:480, radius:180.969984, hp:1000, damage:1.7, speed:1.15})
});
export const LEGENDARY_KINDS = Object.freeze(['gauntlet','hourglass','shinra','giant']);
