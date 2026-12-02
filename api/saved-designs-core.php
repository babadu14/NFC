<?php
declare(strict_types=1);
namespace Nfc\Designs;
use Nfc\Accounts\AccountError;
use PDO;
use Throwable;
function initialize(PDO $db): void {
    $db->exec('CREATE TABLE IF NOT EXISTS saved_designs (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL, name TEXT NOT NULL, snapshot TEXT NOT NULL, preview TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 1, updated_at INTEGER NOT NULL)');
    $db->exec('CREATE INDEX IF NOT EXISTS saved_designs_owner ON saved_designs(user_id, updated_at DESC)');
}
function owned(PDO $db, int $user, mixed $value): array {
    $id=filter_var($value,FILTER_VALIDATE_INT,['options'=>['min_range'=>1]]);
    if ($id===false) throw new AccountError('This saved design could not be found.',404);
    $query=$db->prepare('SELECT * FROM saved_designs WHERE id=? AND user_id=?');$query->execute([$id,$user]);
    return $query->fetch() ?: throw new AccountError('This saved design could not be found.',404);
}
function present(array $row, bool $full=false): array {
    $result=['id'=>(int)$row['id'],'name'=>$row['name'],'preview'=>$row['preview'],'version'=>(int)$row['version'],'updatedAt'=>gmdate('c',(int)$row['updated_at'])];
    if ($full) $result['snapshot']=json_decode($row['snapshot'],true,16,JSON_THROW_ON_ERROR);
    return $result;
}
function read(PDO $db,int $user,mixed $id): array {
    if ($id!==null) return ['ok'=>true,'design'=>present(owned($db,$user,$id),true)];
    $query=$db->prepare('SELECT id,name,preview,version,updated_at FROM saved_designs WHERE user_id=? ORDER BY updated_at DESC,id DESC LIMIT 30');$query->execute([$user]);
    return ['ok'=>true,'designs'=>array_map(static fn(array $row): array=>present($row),$query->fetchAll())];
}
function image(mixed $value,int $max,bool $optional=true): string {
    if ($optional && $value==='') return '';
    if (!is_string($value) || strlen($value)>$max || !preg_match('~^data:image/(png|jpeg|webp);base64,([a-zA-Z0-9+/=]+)$~D',$value,$match)) throw new AccountError('Please use a PNG, JPG or WebP image.',422);
    $binary=base64_decode($match[2],true);$info=$binary===false ? false : @getimagesizefromstring($binary);
    if (!$info || ($info['mime'] ?? '')!=='image/'.$match[1] || $info[0]>8000 || $info[1]>8000) throw new AccountError('Please use a smaller valid image.',422);
    return $value;
}
function snapshot(mixed $data): string {
    if (!is_array($data) || array_is_list($data)) throw new AccountError('Please check your design.',422);
    $safe=[];
    foreach (['background'=>7,'ink'=>7,'title'=>70,'subtitle'=>160,'businessName'=>80,'url'=>2048,'notes'=>400,'font'=>40,'weight'=>3,'align'=>6,'artworkFit'=>7] as $key=>$max) {
        $value=$data[$key] ?? '';
        if (!is_string($value) || preg_match_all('/./us',$value)>$max) throw new AccountError('Please check your design.',422);
        $safe[$key]=$value;
    }
    foreach (['background','ink'] as $key) if (!preg_match('/^#[a-f0-9]{6}$/iD',$safe[$key])) throw new AccountError('Please check your design colors.',422);
    foreach (['logo'=>1500000,'artwork'=>2400000] as $key=>$max) $safe[$key]=image($data[$key] ?? '',$max);
    $safe['backing']=($data['backing'] ?? true)===true;
    $numeric=['titleSize','logoSize'];
    foreach (['title','subtitle','logo','artwork'] as $layer) foreach (['X','Y','Scale','Rotation','Width','Height'] as $suffix) $numeric[]=$layer.$suffix;
    foreach ($numeric as $key) if (isset($data[$key])) {
        if (!is_numeric($data[$key]) || !is_finite((float)$data[$key]) || abs((float)$data[$key])>2000) throw new AccountError('Please check your design layout.',422);
        $safe[$key]=(float)$data[$key];
    }
    $shapes=$data['shapes'] ?? [];
    if (!is_array($shapes) || !array_is_list($shapes) || count($shapes)>50 || strlen(json_encode($shapes,JSON_THROW_ON_ERROR))>100000) throw new AccountError('Please check your design shapes.',422);
    $safe['shapes']=$shapes;
    return json_encode($safe,JSON_UNESCAPED_UNICODE|JSON_UNESCAPED_SLASHES|JSON_THROW_ON_ERROR);
}
function write(PDO $db,int $user,string $action,array $body): array {
    $db->exec('BEGIN IMMEDIATE');
    try {
        $row=isset($body['id']) ? owned($db,$user,$body['id']) : null;
        if ($action==='delete-design') {
            if (!$row) throw new AccountError('This saved design could not be found.',404);
            if (($body['version'] ?? null)!==(int)$row['version']) throw new AccountError('This design changed on another device. Refresh your saved designs and try again.',409);
            $query=$db->prepare('DELETE FROM saved_designs WHERE id=? AND user_id=?');$query->execute([$row['id'],$user]);
            $db->exec('COMMIT');return ['ok'=>true];
        }
        if ($action==='duplicate-design') {
            if (!$row) throw new AccountError('This saved design could not be found.',404);
            $name=implode('',array_slice(preg_split('//u',$row['name'],-1,PREG_SPLIT_NO_EMPTY),0,70)).' (copy)';$snapshot=$row['snapshot'];$preview=$row['preview'];$row=null;
        } else {
            $name=\Nfc\Accounts\text($body,'name',80);$snapshot=snapshot($body['snapshot'] ?? null);$preview=image($body['preview'] ?? null,200000,false);
            if ($row && ($body['version'] ?? null)!==(int)$row['version']) throw new AccountError('This design changed on another device. Refresh your saved designs and try again.',409);
        }
        if ($row) {
            $query=$db->prepare('UPDATE saved_designs SET name=?,snapshot=?,preview=?,version=version+1,updated_at=? WHERE id=? AND user_id=?');$query->execute([$name,$snapshot,$preview,time(),$row['id'],$user]);$id=(int)$row['id'];
        } else {
            $query=$db->prepare('SELECT count(*) FROM saved_designs WHERE user_id=?');$query->execute([$user]);
            if ((int)$query->fetchColumn()>=30) throw new AccountError('You can save up to 30 designs. Delete an unused design to make room.',422);
            $query=$db->prepare('INSERT INTO saved_designs(user_id,name,snapshot,preview,updated_at) VALUES(?,?,?,?,?)');$query->execute([$user,$name,$snapshot,$preview,time()]);$id=(int)$db->lastInsertId();
        }
        $result=present(owned($db,$user,$id));$db->exec('COMMIT');return ['ok'=>true,'design'=>$result];
    } catch (Throwable $error) {$db->exec('ROLLBACK');throw $error;}
}
