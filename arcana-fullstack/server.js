const express=require('express'),bcrypt=require('bcryptjs'),jwt=require('jsonwebtoken'),cookies=require('cookie-parser'),{randomInt}=require('crypto');
const deck=require('./deck.json'),POS=['Past','Present','Future'];
module.exports=function createApp(pool,secret){
 const app=express();app.use(express.json({limit:'10kb'}),cookies(),express.static(__dirname+'/public'));
 const wrap=f=>(q,r,n)=>f(q,r,n).catch(n);
 app.use((q,r,n)=>{try{q.user=jwt.verify(q.cookies.token,secret,{algorithms:['HS256']})}catch{}n()});
 const need=(q,r,n)=>q.user?n():r.status(401).json({error:'Please sign in.'});
 const login=(r,u)=>r.cookie('token',jwt.sign({id:u.id,email:u.email},secret,{expiresIn:'7d'}),{httpOnly:true,sameSite:'strict',secure:process.env.COOKIE_SECURE==='true',maxAge:6048e5}).json({email:u.email});
 const creds=b=>typeof b.email==='string'&&/^\S+@\S+\.\S+$/.test(b.email)&&typeof b.password==='string'&&b.password.length>=8&&b.password.length<=72;
 app.get('/api/me',(q,r)=>r.json({email:q.user?q.user.email:null}));
 app.post('/api/auth/register',wrap(async(q,r)=>{if(!creds(q.body))return r.status(400).json({error:'Use a valid email and at least 8 characters.'});
  const res=await pool.query('INSERT INTO users(email,password_hash) VALUES($1,$2) ON CONFLICT (email) DO NOTHING RETURNING id,email',[q.body.email.toLowerCase(),await bcrypt.hash(q.body.password,12)]);
  if(!res.rows[0])return r.status(409).json({error:'That email already has an account.'});login(r,res.rows[0])}));
 app.post('/api/auth/login',wrap(async(q,r)=>{const bad=()=>r.status(401).json({error:'Email or password is incorrect.'});if(!creds(q.body))return bad();
  const u=(await pool.query('SELECT * FROM users WHERE email=$1',[q.body.email.toLowerCase()])).rows[0];
  if(!u||!await bcrypt.compare(q.body.password,u.password_hash))return bad();login(r,u)}));
 app.post('/api/auth/logout',(q,r)=>r.clearCookie('token').json({}));
 app.post('/api/readings',wrap(async(q,r)=>{const question=String(q.body.question||'').slice(0,160),left=deck.map((_,i)=>i);
  const cards=POS.map(position=>{const n=left.splice(randomInt(left.length),1)[0],reversed=!!q.body.reversed&&randomInt(100)<35;return{position,n,name:deck[n][0],reversed,meaning:deck[n][reversed?2:1]}});
  let id=null;if(q.user){const db=await pool.connect();try{await db.query('BEGIN');
   id=(await db.query('INSERT INTO readings(user_id,question) VALUES($1,$2) RETURNING id',[q.user.id,question])).rows[0].id;
   for(const c of cards)await db.query('INSERT INTO drawn_cards(reading_id,card_id,position,reversed) VALUES($1,$2,$3,$4)',[id,c.n,c.position,c.reversed]);
   await db.query('COMMIT')}catch(e){await db.query('ROLLBACK');throw e}finally{db.release()}}
  r.status(201).json({id,question,cards})}));
 app.get('/api/readings',need,wrap(async(q,r)=>{const rows=(await pool.query('SELECT r.id,r.question,r.note,r.created_at,d.position,d.reversed,d.card_id,c.name FROM readings r JOIN drawn_cards d ON d.reading_id=r.id JOIN tarot_cards c ON c.id=d.card_id WHERE r.user_id=$1',[q.user.id])).rows,out={};
  for(const x of rows)(out[x.id]||={id:x.id,question:x.question,note:x.note,date:x.created_at,cards:[]}).cards.push({n:x.card_id,position:x.position,name:x.name,reversed:x.reversed});
  r.json(Object.values(out).sort((a,b)=>b.id-a.id))}));
 const own=sql=>wrap(async(q,r)=>{const id=Number(q.params.id);if(!Number.isInteger(id))return r.sendStatus(404);
  const args=sql.startsWith('UPDATE')?[id,q.user.id,String(q.body.note||'').slice(0,1000)]:[id,q.user.id];
  const res=await pool.query(sql,args);res.rowCount?r.json({}):r.sendStatus(404)});
 app.put('/api/readings/:id/journal',need,own('UPDATE readings SET note=$3 WHERE id=$1 AND user_id=$2'));
 app.delete('/api/readings/:id',need,own('DELETE FROM readings WHERE id=$1 AND user_id=$2'));
 app.use((e,q,r,n)=>{console.error(e.message);r.status(e.status||500).json({error:'Something went wrong. Please try again.'})});
 return app}
