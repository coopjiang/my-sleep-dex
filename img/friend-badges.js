// Public RaenonX Pokédex medalGroup and /en/stats/friend-medal/{1..4}.
// Keys are form IDs, not Candy families. Mew and Darkrai have no medal group.
window.FriendBadges=(()=>{
 const byId=Object.create(null);
 function group(levels,ids){
   Object.freeze(levels);
   for(const id of ids.split(' '))byId[id]=levels;
 }
 group([10,40,100],'1 4 7 10 11 19 23 25 9001 9001-A2 9002 9007 27 35 37 7006 39 50 52 54 56 58 7045 69 74 79 81 84 92 104 133 9004 9005 9005-A2 147 152 155 158 172 173 174 175 177 179 185 194 7054 202 228 246 252 255 258 280 287 304 316 328 333 353 360 363 9006 371 387 390 393 403 425 438 439 440 447 9009 453 459 517 546 557 590 627 696 710 710-A2 710-A3 710-A4 714 736 742 759 848 872 906 909 912 921 957 974');
 group([10,30,60],'2 5 8 20 24 28 51 53 55 57 70 75 80 82 85 93 105 122 148 153 156 159 176 178 180 195 229 247 253 256 259 281 288 305 311 312 317 329 334 364 372 388 391 394 404 426 454 460 558 591 628 715 737 743 760 907 910 913 922 958 980');
 group([10,25,50],'12 40 83 95 113 115 127 132 198 200 213 214 215 225 302 303 354 359 442 701 702 764 777 778 780 845');
 group([10,20,40],'3 6 9 26 36 38 7007 59 7046 71 76 94 134 135 136 149 150 154 157 160 181 196 197 199 208 242 243 244 245 248 254 257 260 282 289 306 330 365 373 380 381 389 392 395 405 429 430 448 461 462 468 470 471 475 488 518 547 697 700 711 711-A2 711-A3 711-A4 738 849 8001 873 908 911 914 923 959 975');
 const ranks=['bronze','silver','gold'];
 function rank(id,level){
   const levels=byId[id];
   if(!levels||level==null)return null;
   return ranks[levels.filter(n=>level>=n).length-1]??null;
 }
 return Object.freeze({thresholds:Object.freeze(byId),ranks:Object.freeze(ranks),rank});
})();
