# Stage 3 camp placement survey

Run `node --import tsx tools/qa/camp_site_survey.ts > /tmp/anniabreen-camp-sites.json` from the repository root. The survey reads the same versioned terrain, population and housing mask assets as the server. It writes JSON to standard output. It does not open a realm or place camps.

The tool samples 5-by-5 footprints at each tile center in a square extending 16 tiles from every authored camp or dungeon guard site. Each footprint checks all 25 tiles against the exported exclusions and tests their centers with shared collision. The report counts the first refusal or a clear result for each footprint and gives the nearest clear sample per site. The sample dimensions are fixed for comparison between builds. They are not gameplay settings. Overlapping footprints count separately.

On build 0.328 with world hash `e856847b`, the survey checked 11,979 footprints around 11 sites. Nine sites had clear samples, totaling 1,594. Hollowdeep and Wyrmhold had none in the sampled areas. Ashen Barrows had 21 and Silkwood had 103. These results describe the sampled neighborhoods, including approaches to authored camps. They give no estimate of the number of camps that could operate concurrently.

The housing mask provides a conservative starting filter. It includes roads, towns, starter grounds, reserved sites and other static exclusions. Its rules can rule out sites that might later work for camps. A clear sample does not check live houses or claims, routing with a camp in place, local biome preferences, players in sight or regional population limits. The nearest point is a diagnostic coordinate.

For a pilot, evaluate the proposed layout and clear paths against current realm occupancy before admission. Revalidate at commit, then hold the assigned footprint through establishment, occupation and recovery of stored items. Admission must fail if the footprint or an access path is already claimed. Use an empty neutral layout for the first test, with no economic inventory until the NPC-to-camp transfer is durable. Existing authored camp IDs and population recovery remain the comparison baseline.
