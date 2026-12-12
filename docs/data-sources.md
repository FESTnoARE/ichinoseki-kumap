# Data source assessment

Checked 2026-12-12.

## Ichinoseki City: past bear sightings / e-Map
- Official city page: https://www.city.ichinoseki.iwate.jp/archive/contents-119728
- The city directs residents to Ichinoseki e-Map for past bear sighting locations.
- The city e-Map terms page lists "有害鳥獣出没情報" as a published geographic information layer.
- Next step: inspect the public layer's network/data interface and published usage terms; contact the city if reuse/automated retrieval is not clearly authorized.
- Do not scrape private endpoints or bypass access controls.

## Ichinoseki City: @infoCanal / いちのせきメール
- Official page: https://www.city.ichinoseki.iwate.jp/syobo/119/syutsuzyou.html
- City guidance says bear notices are distributed through regional information in the registered email/app service.
- City states users can choose information type and region.
- Next step: establish an authorized subscription and a dedicated forwarding/inbound mailbox or supported export. No mailbox credentials are stored in source control.
- This is the best candidate for timely local alerts if email delivery can be integrated.

## Iwate Prefecture: Bears
- Official instructions: https://www.pref.iwate.jp/kurashikankyou/shizen/yasei/1049881/1096154.html
- Bears is a LINE-linked posting/viewing app with a real-time map; residents can view reports and configure notification areas, including mesh-level areas.
- The public instructions do not document an external API or bulk export.
- Next step: request API/export documentation or permission from the prefecture. Do not automate extraction from authenticated LINE screens.

## Important timing caveat
The city notes that reports may reach the city after a delay and publication depends on the report and circumstances. Therefore show observation time separately from publication/fetch time and never describe the feed as a complete real-time record.

## Safety links
- City safety information: https://www.city.ichinoseki.iwate.jp/archive/contents-158129
- Emergency: call 110 for immediate danger and 119 for injury; app reports are not emergency reports.
