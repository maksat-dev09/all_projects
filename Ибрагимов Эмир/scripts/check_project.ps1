$ErrorActionPreference='Stop'
$root=(Resolve-Path (Join-Path $PSScriptRoot '..')).Path
Set-Location $root
$programRows=@(Get-Content -Encoding UTF8 .\js\programs.js | Where-Object {$_ -match "^\['"})
$programNames=@();$projectPaths=@()
foreach($line in $programRows){
  if($line -match "^\['([^']*)','[^']*','[^']*','([^']*)'"){$programNames+=$matches[1];$projectPaths+=('projects\'+($matches[2] -replace '/', '\'))}
}
$missing=@($projectPaths|Where-Object{!(Test-Path -LiteralPath (Join-Path $root $_))})
$folders=@(Get-ChildItem .\projects -Directory | Where-Object Name -match '^\d{2}_')
$primary=@();$folderIssues=@()
foreach($folder in $folders){
  $files=@(Get-ChildItem $folder.FullName -File | Where-Object Name -ne 'narration-script.md')
  if($files.Count -ne 1){$folderIssues+="$($folder.Name): $($files.Count) primary files"}
  $primary+=$files
}
$empty=@($primary|Where-Object Length -eq 0)
$broken=@()
foreach($page in @('index.html','projects\catalog.html')){
  $base=Split-Path (Join-Path $root $page)
  $html=Get-Content -Raw -Encoding UTF8 (Join-Path $root $page)
  foreach($m in [regex]::Matches($html,'(?:src|href)="([^"]+)"')){
    $ref=$m.Groups[1].Value
    if($ref -match '^(https?:|#|mailto:|data:)'){continue}
    $clean=($ref -split '#')[0]
    if(!$clean){continue}
    $target=[IO.Path]::GetFullPath((Join-Path $base ($clean -replace '/', '\')))
    if(!(Test-Path -LiteralPath $target)){$broken+="$page -> $ref"}
  }
}
Add-Type -AssemblyName System.IO.Compression.FileSystem
$doc=[IO.Compression.ZipFile]::OpenRead((Join-Path $root 'projects\01_word\technology-history.docx'))
$docOk=($doc.GetEntry('_rels/.rels') -and $doc.GetEntry('word/document.xml'));$doc.Dispose()
$book=[IO.Compression.ZipFile]::OpenRead((Join-Path $root 'projects\02_excel\computer-comparison.xlsx'))
$bookOk=($book.GetEntry('_rels/.rels') -and $book.GetEntry('xl/workbook.xml') -and $book.GetEntry('xl/worksheets/sheet1.xml'));$book.Dispose()
$kit=[IO.Compression.ZipFile]::OpenRead((Join-Path $root 'projects\38_7zip\literacy-kit.zip'))
$kitNames=@($kit.Entries|ForEach-Object{$_.FullName -replace '\\','/'});$kitOk=($kitNames -contains 'README.md' -and $kitNames -contains 'checklists/incident-note.csv');$kit.Dispose()
$pdfBytes=[IO.File]::ReadAllBytes((Join-Path $root 'projects\06_publisher\internship-guide.pdf'))
$wavBytes=[IO.File]::ReadAllBytes((Join-Path $root 'projects\32_audacity\digital-literacy.wav'))
$data=Get-Content -Raw -Encoding UTF8 .\js\data.js
$startPractice=$data.IndexOf('practices:[')+11;$endPractice=$data.IndexOf('].map((x,i)',$startPractice);$practiceSegment=$data.Substring($startPractice,$endPractice-$startPractice);$practiceCount=([regex]::Matches($practiceSegment,"(?m)^\s*\['" )).Count;$startCompany=$data.IndexOf('companies:[')+11;$endCompany=$data.IndexOf(',practices:',$startCompany);$companySegment=$data.Substring($startCompany,$endCompany-$startCompany);$companyCount=([regex]::Matches($companySegment,"name:'" )).Count
$features=@{
  'Search and filters'=((Get-Content -Raw .\js\search.js).Contains('filter(items,query,category,format)') -and (Get-Content -Raw .\js\main.js).Contains("addEventListener('input',renderJobs)"));
  'Profile LocalStorage'=(Get-Content -Raw .\js\profile.js).Contains('localStorage.setItem');
  'Applications LocalStorage'=(Get-Content -Raw .\js\applications.js).Contains('localStorage.setItem');
  'Portfolio LocalStorage'=(Get-Content -Raw .\js\portfolio.js).Contains('localStorage.setItem');
  'Responsive breakpoints'=((Get-Content -Raw .\css\responsive.css).Contains('@media(max-width:760px)') -and (Get-Content -Raw .\css\responsive.css).Contains('@media(max-width:430px)'))
}
$gitDir=Join-Path $root 'projects\39_github\.git'
$gitHead=(Get-Content -Raw (Join-Path $gitDir 'HEAD')).Trim()
$commitHash=(Get-Content -Raw (Join-Path $gitDir 'refs\heads\main')).Trim()
$gitIndex=[IO.File]::ReadAllBytes((Join-Path $gitDir 'index'))
$indexSha=[Security.Cryptography.SHA1]::Create().ComputeHash($gitIndex[0..($gitIndex.Length-21)])
$indexChecksum=([BitConverter]::ToString($gitIndex[($gitIndex.Length-20)..($gitIndex.Length-1)])).Replace('-','')
$gitObjectsOk=$true
foreach($objectHash in @($commitHash)){
  $objectPath=Join-Path (Join-Path $gitDir ('objects\'+$objectHash.Substring(0,2))) $objectHash.Substring(2)
  if(!(Test-Path -LiteralPath $objectPath)){$gitObjectsOk=$false;continue}
  $compressed=[IO.File]::ReadAllBytes($objectPath);$source=[IO.MemoryStream]::new($compressed,2,$compressed.Length-6);$inflater=[IO.Compression.DeflateStream]::new($source,[IO.Compression.CompressionMode]::Decompress);$rawStream=[IO.MemoryStream]::new();$inflater.CopyTo($rawStream);$inflater.Dispose();$source.Dispose();$raw=$rawStream.ToArray();$rawStream.Dispose();$objectSha=([BitConverter]::ToString([Security.Cryptography.SHA1]::Create().ComputeHash($raw))).Replace('-','').ToLowerInvariant();if($objectSha -ne $objectHash){$gitObjectsOk=$false}
}
$gitOk=($gitHead -eq 'ref: refs/heads/main' -and $commitHash.Length -eq 40 -and $gitIndex.Length -eq 116 -and [Text.Encoding]::ASCII.GetString($gitIndex[0..3]) -eq 'DIRC' -and [Text.Encoding]::ASCII.GetString($gitIndex[8..11]) -eq ([char]0+[char]0+[char]0+[char]1) -and $indexChecksum -eq ([BitConverter]::ToString($indexSha)).Replace('-','') -and $gitObjectsOk)
"PROGRAMS=$($programRows.Count) UNIQUE=$(@($programNames|Sort-Object -Unique).Count)"
"PROJECT_FOLDERS=$($folders.Count) PRIMARY_FILES=$($primary.Count) MISSING=$($missing.Count) EMPTY=$($empty.Count) FOLDER_ISSUES=$($folderIssues.Count)"
"BROKEN_STATIC_LINKS=$($broken.Count) DOCX_OOXML=$docOk XLSX_OOXML=$bookOk ZIP_CONTENTS=$kitOk GIT_REPOSITORY=$gitOk PDF_SIGNATURE=$([Text.Encoding]::ASCII.GetString($pdfBytes[0..7])) WAV_SIGNATURE=$([Text.Encoding]::ASCII.GetString($wavBytes[0..3]))"
"PRACTICE_DATA_ROWS=$practiceCount COMPANIES=$companyCount"
foreach($name in $features.Keys){"$name=$($features[$name])"}
if($missing){$missing};if($broken){$broken};if($folderIssues){$folderIssues};if($empty){$empty}
if($practiceCount-ne 20 -or $companyCount-ne 10 -or $programRows.Count-ne 40 -or @($programNames|Sort-Object -Unique).Count-ne 40 -or $folders.Count-ne 40 -or $primary.Count-ne 40 -or $missing.Count -or $empty.Count -or $broken.Count -or $folderIssues.Count -or !$docOk -or !$bookOk -or !$kitOk -or !$gitOk -or $pdfBytes[0]-ne 37 -or $pdfBytes[1]-ne 80 -or $wavBytes[0]-ne 82 -or @($features.Values|Where-Object{!$_}).Count){exit 1}
