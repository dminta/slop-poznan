[out:json][timeout:240];
// Land-use areas that can furnish blank unmapped land (Poznań admin_level=8 boundary, relation 165941): allotments,
// garages, construction, farmland, meadow, brownfield, greenfield, orchard, plant_nursery, vineyard, flowerbed, village_green.
area(id:3600165941)->.city;
(
  way["landuse"~"^(allotments|garages|construction|farmland|farmyard|meadow|brownfield|greenfield|orchard|plant_nursery|vineyard|flowerbed|village_green|depot|landfill|quarry)$"](area.city);
  relation["landuse"~"^(allotments|garages|construction|farmland|farmyard|meadow|brownfield|greenfield|orchard|plant_nursery|vineyard|flowerbed|village_green|depot|landfill|quarry)$"](area.city);
);
out body geom;
