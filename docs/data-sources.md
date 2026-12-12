# Data source assessment

Checked 2026-12-12.

## Ichinoseki City: past bear sightings / e-Map
- Official city page: https://www.city.ichinoseki.iwate.jp/archive/contents-119728
- The city directs residents to Ichinoseki e-Map for past bear sighting locations.
- The city terms page lists "有害鳥獣出没情報" as a published layer, but its usage terms state that the information may be used only within the scope of personal use under copyright law. It also prohibits commercial/profit-purpose use and the page footer says unauthorized reproduction is prohibited.
- Therefore this project must NOT copy, scrape, bulk-download, redistribute, or automatically republish e-Map content unless the city gives explicit written permission or publishes a reuse license/API that permits it.
- Contact the city policy/geographic information contact and the Forestry Promotion Division to request a permitted feed/export and clarify attribution and redistribution conditions.

## Ichinoseki City: @infoCanal / いちのせきメール
- Official page: https://www.city.ichinoseki.iwate.jp/syobo/119/syutsuzyou.html
- City guidance says bear notices are distributed through regional information in the registered email/app service; users can choose information type and region.
- This is the most promising timely source, but subscription for an individual recipient does not automatically grant permission to republish notices in a public app.
- Request permission for automated ingestion and public display. If approved, use a dedicated authorized recipient/inbound email route. Never put mailbox credentials or tokens in source control.

## Iwate Prefecture: Bears
- Official instructions: https://www.pref.iwate.jp/kurashikankyou/shizen/yasei/1049881/1096154.html
- Bears is a LINE-linked posting/viewing app with a real-time map; residents can view reports and configure notification areas, including mesh-level areas.
- The public instructions do not document an external API or bulk export.
- Request API/export documentation and written permission for secondary display. Do not automate extraction from authenticated LINE screens or undocumented private endpoints.

## Integration gate
No public-source adapter may be enabled until its data access method and reuse/display rights are confirmed. The UI can be developed against the normalized data contract in the meantime. If a source declines permission, link to its official page rather than copying its records.

## Important timing caveat
The city notes that reports may reach the city after a delay and publication depends on the report and circumstances. Therefore show observation time separately from publication/fetch time and never describe the feed as a complete real-time record.

## Safety links
- City safety information: https://www.city.ichinoseki.iwate.jp/archive/contents-158129
- Emergency: call 110 for immediate danger and 119 for injury; app reports are not emergency reports.
