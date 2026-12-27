Neroli's Lab
Copyright The Neroli's Lab Authors

## My Sleep Dex asset credits

[Island artwork](https://github.com/nerolis-lab/nerolis-lab/tree/d3753f148c0d40366e332b2ae51fdef855818b96/frontend/public/images/island) and [recipe artwork](https://github.com/nerolis-lab/nerolis-lab/tree/d3753f148c0d40366e332b2ae51fdef855818b96/frontend/public/images/recipe) are sourced from Neroli's Lab at revision `d3753f148c0d40366e332b2ae51fdef855818b96`. The PNG files were converted to WebP for local use. The two EX maps share their base island icons. The original Cyan Beach and Cyan Beach EX backgrounds are identical and use a single copy here.

The upstream repository includes the [Apache License 2.0](nerolis-LICENSE.md). Pokémon game artwork and trademarks remain the property of their respective owners. Pokémon © Nintendo, Creatures, GAME FREAK and The Pokémon Company.

## Pokémon illustrations and icons

- [Neroli's Lab Pokémon artwork](https://github.com/nerolis-lab/nerolis-lab/tree/d3753f148c0d40366e332b2ae51fdef855818b96/frontend/public/images/pokemon) provides 503 PNG files in `img/full` and `img/full/shiny`. The local filenames match the fieldbook's form IDs. The extra skill and stat icons in `img/decor` come from [the same revision](https://github.com/nerolis-lab/nerolis-lab/tree/d3753f148c0d40366e332b2ae51fdef855818b96/frontend/public/images). The app uses category icons for some skill variants and displays the full skill name in the profile.
- [Serebii Pokémon Sleep](https://www.serebii.net/pokemonsleep/) provides both forms for Frosmoth, Snom, Hisuian Growlithe, Hisuian Arcanine, Halloween Pikachu (Purple), Halloween Eevee (Purple) and Holiday Riolu. The Main Skill Seed and Sub Skill Seed icons come from its [item list](https://www.serebii.net/pokemonsleep/items.shtml).
- Shiny Mew and Darkrai use [Pokémon HOME images from PokéAPI](https://github.com/PokeAPI/sprites/tree/master/sprites/pokemon/other/home/shiny). Shiny Captain Pikachu uses [Pokémon GO artwork from Serebii](https://www.serebii.net/pokemongo/pokemon/025.shtml). These three previews illustrate alternate colors. Availability and appearance in Pokémon Sleep may differ.
- The original Box thumbnails, ingredient, berry, type, skill and ribbon icons come from [RaenonX](https://pks.raenonx.cc/en/pokedex).
- [RaenonX](https://pks.raenonx.cc/en/pokedex) also provides the specialty, inventory and nature icons in `img/specialty`. These use the site's generic berry, mainSkill, ingredient, all3, bag, speed, mood, exp and mint pictograms.

## Research areas and ranks

The Basic, Great, Ultra and Master rank icons in `img/islands/rank-*.png` are unmodified [Neroli’s Lab assets](https://github.com/nerolis-lab/nerolis-lab/tree/d3753f148c0d40366e332b2ae51fdef855818b96/frontend/public/images/misc) from the same revision and license as the island artwork.

The encounter table uses public facts from the nine [RaenonX maps](https://pks.raenonx.cc/en/map) and the [individual form pages](https://pks.raenonx.cc/en/pokedex). Each entry uses the lowest Snorlax rank among the listed sleep styles for that form and area. Strength thresholds come from that area's rank table. The two EX areas are separate. Incense, mythical encounters and Captain Pikachu are identified separately from normal appearances. Event availability can change.

## Team calculations

The public recipe requirements, base Strength values and island data in
`live-teams.js` were adapted from the [Neroli's Lab game data](https://github.com/nerolis-lab/nerolis-lab/tree/d3753f148c0d40366e332b2ae51fdef855818b96/common/src).
My Sleep Dex converts the data to local ingredient and berry IDs and runs its own lineup search.
