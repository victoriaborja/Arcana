const {Pool}=require('pg'),fs=require('fs'),createApp=require('./server'),deck=require('./deck.json');
(async()=>{if(!process.env.JWT_SECRET)throw Error('Set JWT_SECRET');if(!process.env.DATABASE_URL)throw Error('Set DATABASE_URL');const pool=new Pool({connectionString:process.env.DATABASE_URL,options:'-c search_path=arcana'});
await pool.query('CREATE SCHEMA IF NOT EXISTS arcana');
await pool.query(fs.readFileSync('schema.sql','utf8'));
for(const[i,c]of deck.entries())await pool.query('INSERT INTO tarot_cards VALUES($1,$2,$3,$4) ON CONFLICT (id) DO NOTHING',[i,...c]);
const port=Number(process.env.PORT)||3000;
createApp(pool,process.env.JWT_SECRET).listen(port,'0.0.0.0',()=>console.log(`Listening on port ${port}`))})();
