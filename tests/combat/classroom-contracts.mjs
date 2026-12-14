// Independent of the software version and of values reported by the SUT.
const contracts={
 current:{damage:140,victoryMs:3000,field:true},
 v3632:{damage:111,victoryMs:3500,field:false}
};
export function classroomContract(id=process.env.CLASSROOM_CONTRACT||'current'){
 if(!Object.hasOwn(contracts,id))throw Error('UNKNOWN_CLASSROOM_CONTRACT');
 return {...contracts[id]};
}
export function roundPlan(players,rounds,group,round){
 const long=players===20&&group==='same'&&rounds===10;
 const natural=long&&(round===2||round===10);
 const seconds=long||group==='fresh'?120:players===30?90:20;
 return {natural,seconds,deadlineMs:natural?360000:(seconds+25)*1000};
}
