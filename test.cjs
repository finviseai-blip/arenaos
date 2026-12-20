const test=require('node:test'),assert=require('node:assert/strict'),v=require('./backend/src/validate')
const player={full_name:'Test Person',age:25,email:'test@example.com',phone:'+919876543210'}
const team={team_name:'Test Club',captain_name:'Test Captain',captain_email:player.email,captain_phone:player.phone,players:[player]}
test('valid team',()=>assert.deepEqual(v.team.parse(team),team))
test('invalid contacts and age',()=>{
 for(const patch of [{age:0},{age:2.3},{email:'invalid'},{phone:'xxx'},{full_name:' '}])
 assert.equal(v.team.safeParse({...team,players:[{...player,...patch}]}).success,false)
})
test('no identity or count overrides',()=>{
 for(const patch of [{host_user_id:'other'},{captain_user_id:'other'},{registered:0},{players_per_team:1}])
 assert.equal(v.team.safeParse({...team,...patch}).success,false)
})
test('restricted changes',()=>{
 assert(v.state.safeParse({closed:true}).success)
 assert(!v.state.safeParse({closed:true,registered:0}).success)
})
