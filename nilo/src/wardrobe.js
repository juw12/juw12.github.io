/* What he can wear. Every thing makes one small difference on the road (rules.js reads `perk`). */
(function () {
  "use strict";
  window.NILO.wardrobe = [
    { id: "none", name: "The apron", says: "He owns one.", perk: {} },
    { id: "jester", name: "Jester hat", says: "20% more noses", price: 90, perk: { noses: 1.2 } },
    { id: "shoes", name: "Clown shoes", says: "Every gag 10% funnier", price: 220, perk: { gag: 1.1 } },
    { id: "dress", name: "Granny's Sunday dress", says: "The first compliment is not for him", price: 400, perk: { guard: 1 } },
    { id: "hair", name: "Lovely hair", says: "Compliments hurt 25% less", pack: true, perk: { love: 0.75 } },
    { id: "wool", name: "The sheep", says: "20% more laughs at the start", pack: true, perk: { fame: 1.2 } },
    { id: "king", name: "Bucket King", says: "Three compliments bounce off", pack: true, perk: { guard: 3 } },
    { id: "crown", name: "The crown", says: "Twice as many noses. Beat King Vex to get it.", after: 20, perk: { noses: 2 } },
  ];
})();
