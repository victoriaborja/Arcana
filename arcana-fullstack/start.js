const {Pool}=require('pg'),fs=require('fs'),createApp=require('./server'),deck=require('./deck.json');
(async()=>{if(!process.env.JWT_SECRET)throw Error('Set JWT_SECRET');const pool=new Pool({connectionString:process.env.DATABASE_URL});
await pool.query(fs.readFileSync('schema.sql','utf8'));
for(const[i,c]of deck.entries())await pool.query('INSERT INTO tarot_cards VALUES($1,$2,$3,$4) ON CONFLICT (id) DO NOTHING',[i,...c]);
createApp(pool,process.env.JWT_SECRET).listen(3000,()=>console.log('http://localhost:3000'))})();
