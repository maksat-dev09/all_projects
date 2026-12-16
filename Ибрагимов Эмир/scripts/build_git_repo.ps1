$ErrorActionPreference='Stop'
$repo=Join-Path $PSScriptRoot '..\projects\39_github'
$git=Join-Path $repo '.git'
$note=Join-Path $repo 'computer-notes.md'
$utf8=[Text.UTF8Encoding]::new($false)
function U32([uint32]$value){$b1=[byte](($value -shr 24) -band 255);$b2=[byte](($value -shr 16) -band 255);$b3=[byte](($value -shr 8) -band 255);$b4=[byte]($value -band 255);return [byte[]]@($b1,$b2,$b3,$b4)}
function GitObject([string]$kind,[byte[]]$data){
  $header=[Text.Encoding]::ASCII.GetBytes("$kind $($data.Length)`0")
  $raw=[byte[]]::new($header.Length+$data.Length);[Array]::Copy($header,0,$raw,0,$header.Length);[Array]::Copy($data,0,$raw,$header.Length,$data.Length)
  $sha=[Security.Cryptography.SHA1]::Create();$hash=$sha.ComputeHash($raw);$hex=([BitConverter]::ToString($hash)).Replace('-','').ToLowerInvariant()
  $compressedStream=[IO.MemoryStream]::new();$deflater=[IO.Compression.DeflateStream]::new($compressedStream,[IO.Compression.CompressionLevel]::Optimal,$true);$deflater.Write($raw,0,$raw.Length);$deflater.Dispose();$compressed=$compressedStream.ToArray();$compressedStream.Dispose()
  [uint64]$a=1;[uint64]$b=0;foreach($byte in $raw){$a=($a+$byte)%65521;$b=($b+$a)%65521};$adler=([uint32](($b -shl 16)-bor $a));$tail=U32 $adler
  $z=[byte[]]::new(2+$compressed.Length+4);$z[0]=0x78;$z[1]=0x9c;[Array]::Copy($compressed,0,$z,2,$compressed.Length);[Array]::Copy($tail,0,$z,2+$compressed.Length,4)
  $objectPath=Join-Path (Join-Path $git ('objects\'+$hex.Substring(0,2))) $hex.Substring(2);[IO.Directory]::CreateDirectory((Split-Path $objectPath))|Out-Null;[IO.File]::WriteAllBytes($objectPath,$z)
  return @{Hash=$hex;Raw=$raw;Bytes=$hash}
}
[IO.Directory]::CreateDirectory((Join-Path $git 'objects'))|Out-Null
[IO.Directory]::CreateDirectory((Join-Path $git 'refs\heads'))|Out-Null
[IO.Directory]::CreateDirectory((Join-Path $git 'info'))|Out-Null
$content=[IO.File]::ReadAllBytes($note);$blob=GitObject 'blob' $content
$treePayload=[IO.MemoryStream]::new();$treePayload.Write([Text.Encoding]::ASCII.GetBytes("100644 computer-notes.md`0"),0,25);$treePayload.Write($blob.Bytes,0,$blob.Bytes.Length);$treeData=$treePayload.ToArray();$treePayload.Dispose();$tree=GitObject 'tree' $treeData
$stamp=[DateTimeOffset]::UtcNow.ToUnixTimeSeconds();$commitText="tree $($tree.Hash)`nauthor PRACTICE HUB Student <student@example.org> $stamp +0000`ncommitter PRACTICE HUB Student <student@example.org> $stamp +0000`n`nAdd computer technology study notes`n";$commit=GitObject 'commit' $utf8.GetBytes($commitText)
[IO.File]::WriteAllText((Join-Path $git 'HEAD'),"ref: refs/heads/main`n",$utf8)
[IO.File]::WriteAllText((Join-Path $git 'refs\heads\main'),$commit.Hash+"`n",$utf8)
[IO.File]::WriteAllText((Join-Path $git 'config'),"[core]`n`t repositoryformatversion = 0`n`t filemode = false`n`t bare = false`n`t logallrefupdates = true`n",$utf8)
[IO.File]::WriteAllText((Join-Path $git 'description'),'PRACTICE HUB computer technology learning repository',$utf8)
[IO.File]::WriteAllText((Join-Path $git 'info\exclude'),"# Local repository ignores`n",$utf8)
# Git index v2 with one tracked entry, so a compatible Git client sees a clean initial commit.
$pathBytes=[Text.Encoding]::UTF8.GetBytes('computer-notes.md');$index=[IO.MemoryStream]::new();$index.Write([Text.Encoding]::ASCII.GetBytes('DIRC'),0,4);$index.Write((U32 2),0,4);$index.Write((U32 1),0,4)
$zero=U32 0;for($i=0;$i -lt 6;$i++){$index.Write($zero,0,4)};$index.Write((U32 33188),0,4);$index.Write((U32 0),0,4);$index.Write((U32 0),0,4);$index.Write((U32 ([uint32]$content.Length)),0,4);$index.Write($blob.Bytes,0,$blob.Bytes.Length)
$flags=[byte[]]@((($pathBytes.Length -shr 8)-band 255),($pathBytes.Length-band 255));$index.Write($flags,0,2);$index.Write($pathBytes,0,$pathBytes.Length);$index.WriteByte(0)
while(($index.Length%8)-ne 0){$index.WriteByte(0)};$indexBytes=$index.ToArray();$index.Dispose();$sum=[Security.Cryptography.SHA1]::Create().ComputeHash($indexBytes);$fullIndex=[byte[]]::new($indexBytes.Length+$sum.Length);[Array]::Copy($indexBytes,$fullIndex,$indexBytes.Length);[Array]::Copy($sum,0,$fullIndex,$indexBytes.Length,$sum.Length);[IO.File]::WriteAllBytes((Join-Path $git 'index'),$fullIndex)
Write-Output "Created local Git repository: $git"
Write-Output "Initial commit: $($commit.Hash)"
