'use strict';
// Exclusions are a directed filter on future offers. Separate tier variants
// share a family. Mutually exclusive offer groups are stored as sets.
function Offers(D){
 const E=D.effects,keys=Object.keys(E),forbidden=Object.fromEntries(keys.map(k=>[k,new Set([k])]));
 function ids(raw){return raw.split(' ').flatMap(x=>x.endsWith('*')?keys.filter(k=>k.startsWith(x.slice(0,-1))):[x]).filter(k=>E[k])}
 function block(a,b,both=false){
   for(let u of ids(a))for(let v of ids(b)){forbidden[u].add(v);if(both)forbidden[v].add(u)}
 }
 function family(raw){block(raw,raw)}
 for(let name of ['BandOfThieves','VIPAccess','SilverDestiny','CelestialBlessing','Electrocharge','GlassCannon_','AdvancedLoan','AllThatShimmers',
    'BonusGift','Epoch','HeroicGrabBag','JeweledLotus_','TradeSector','PandorasItems','SpreadingRoots','GoldDestiny','PrismaticDestiny','Slammin',
    'DangerousDuet','GroupHug','Augment19_Manager_StakeholderMeeting','Augment19_Manager_ManagementTrack','InvestedPlus','BranchingOut',
    'MoneyHungry','GoldenGamble','WorththeWait','NestingAnvils','TonsOfStats','CheatCode','SalvageBin','BoosterPack','FighterFlight','Verticality'])family(name+'*');
 family('BackupBows CarveAPath ExtraBuckles FlowingTears');
 const group='GroupHug* DangerousDuet*';
 family(group);
 block(group,'BoxingLessons GlassCannon_* HoldTheLine InfinityProtection',true);
 block('TwinGuardians','HoldTheLine SoloPlate',true);
 block('GoodForSomethingI MakeshiftArmorI MakeshiftArmorII','CyberneticImplants_Gold CyberneticUplink_Gold',true);
 block('MakeshiftArmorI MakeshiftArmorII','LuckyGlovesPlus CryMeARiver PromisedProtection',true);
 block('CraftedCrafting','SalvageBin*',true);
 block('LatentForge ForgedInStrength PortableForge','NestingAnvils* SweetTreats PortableForge',true);
 block('ForgedInStrength','LivingForge',true);
 block('PandorasBench','Expedition Cloning ClearMind ClutteredMind',true);
 block('PandorasItems*','Slammin*',true);
 block('VIPAccess*','SilverDestiny* GoldDestiny* PrismaticDestiny* PandorasBox',true);
 block('BonusGift*','ForgeAFriend ConstructACompanion MissedConnections',true);
 block('BoosterPack*','PlotArmor',true);
 block('CookingPot','SpreadingRoots* TheTraitTree*',true);
 block('DoubleTrouble BuildABud WorththeWait*','18_WeightTheWorth',true);
 block('HeartOfSteel DeadlierBlades DeadlierCaps','SalvageBin* SoloPlate SpiritOfRedemption',true);
 block('SoloPlate SpiritOfRedemption','SeraphimsStaff',true);
 block('DeadlierBlades','DeadlierCaps',true);
 block('SoloPlate','SpiritOfRedemption',true);
 block('Hustler HedgeFund','InvestedPlus*',true);
 block('NoScoutNoPivot','Dummify Recombobulator PandorasBox',true);
 block('Pinata','Dummify',true);
 block('Augment19_Heartsteel_SmallSquad','19_HeartsteelPrismaticTour*',true);
 block('SpreadingRoots* TheTraitTree*','URF',true);
 block('Augment19_Manager_StakeholderMeeting*','Augment19_Manager_ManagementTrack*',true);
 block('TradeSector*','CommerceCore',true);
 block('CursedCrown','TraitLadder',true);
 block('Hustler','InvestmentStrategy* CapitalGains* HedgeFund',true);
 block('ClearMind','ClutteredMind',true);
 block('DuplicatorDeal','BuildABud DoubleTrouble StarOfTheShow',true);
 family(keys.filter(k=>k.includes('PrismaticTour')).join(' '));
 family(keys.filter(k=>k.endsWith('HeroAugment')).join(' '));
 for(let k of keys)if(k.endsWith('Crown')&&k.startsWith('19_'))block(k,k.replace(/Crown$/,'Circlet'),true);
 function eligible(p,k){
   if(!E[k])return false;
   for(let owned of p.aug)if(forbidden[owned]?.has(k))return false;
   let need=D.rewards.prereq[k];
   if(need&&(p.tr[need[0]]||0)<need[1]||k==='19_TrueDamagePrismaticTour'&&p.hp<40)return false;
   if(k.startsWith('VIPAccess')&&p.g<-(+E[k].grant.split(' ')[0].slice(1)||0))return false;
   return true
 }
 return {forbidden,eligible}
}
if(typeof module!=='undefined'&&module.exports)module.exports=Offers;
