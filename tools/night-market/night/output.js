'use strict';
const fs=require('node:fs'),path=require('node:path');
const {ROOT}=require('../page');
const output=path.join(ROOT,'dist/night-check');
for(const dir of ['shots','results'])fs.mkdirSync(path.join(output,dir),{recursive:true});
module.exports=output;
