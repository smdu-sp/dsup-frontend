# Recria o banco dsup-demo com os dados fictícios. Rodar na pasta dsup-frontend.
set -e
PW=$(node -e "require('dotenv').config({quiet:true});const u=new URL(process.env.DATABASE_URL);console.log(decodeURIComponent(u.password))"); U=$(node -e "require('dotenv').config({quiet:true});console.log(new URL(process.env.DATABASE_URL).username)")
docker exec -e MYSQL_PWD="$PW" mysql mysql -u"$U" -e 'DROP DATABASE IF EXISTS `dsup-demo`; CREATE DATABASE `dsup-demo` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci'
export DATABASE_URL="$(node -e "require('dotenv').config({quiet:true});const u=new URL(process.env.DATABASE_URL);u.pathname='/dsup-demo';console.log(u.toString())")"
npx prisma migrate deploy >/dev/null
node "$(dirname "$0")/dados-demo.cjs"
