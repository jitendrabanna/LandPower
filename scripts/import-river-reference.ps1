$ErrorActionPreference = 'Stop'
$page = Get-Content -LiteralPath 'reference/river-oaks-source.html' -Raw
$plotJson = [regex]::Match($page, 'const PLOTS = (\[.*?\]);', 'Singleline').Groups[1].Value
if (-not $plotJson) { throw 'Plot data not found; no import written.' }
$plots = $plotJson | ConvertFrom-Json
$measurements = ((Get-Content -LiteralPath 'reference/river-oaks-measurements.js' -Raw) -replace '^window.GROUND_MEASUREMENTS=', '' -replace ';\s*$', '') | ConvertFrom-Json -AsHashtable
$records = @($plots | Where-Object ph -eq 'Ph2' | ForEach-Object {
  $p = $_; $m = $measurements[[string]$p.num]
  if (-not $m -or $p.status -notin @('Available','Booked','Registered')) { throw 'Unmapped source record.' }
  [ordered]@{number=[int]$p.num;status=$p.status;sudaArea=$m.suda;groundArea=$m.groundarea;squareArea=$m.sqarea;north=$m.ground_n;south=$m.ground_s;east=$m.ground_e;west=$m.ground_w;shape=$m.shape;customer=[string]$p.customer;documentNo=[string]$p.doc;registrationDate=[string]$p.regdate}
})
if ($records.Count -ne 141 -or ($records.number | Sort-Object -Unique).Count -ne 141) { throw 'Unexpected Phase II inventory.' }
$json = ConvertTo-Json -InputObject $records -Depth 12
$output = "import type { RiverSourceRecord } from '../domain/types.ts';`n`n// Exact Phase II records from the client-supplied website, captured 23 November 2026.`nexport const RIVER_SOURCE_RECORDS: RiverSourceRecord[] = " + $json + ";`n"
Write-Output $output
