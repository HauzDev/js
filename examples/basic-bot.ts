import { Client, NotificationFlagsBitField, PollBuilder } from "../src"

const client = new Client({
  notifications: new NotificationFlagsBitField(["Mention"]).bitfield,
  posts: 3, // posts e comentários das comunidades onde o app está instalado
})

client.on("ready", () => console.log(`Online como @${client.user.username}`))

// Responde menções.
client.on("notification", async (n) => {
  if (n.type !== "MENTION" || !n.postId) return
  const post = await n.fetchPost()
  if (/enquete/i.test(post.content)) {
    await post.reply({ content: "Vote:", poll: new PollBuilder().setTitle("Go ou Rust?").addOptions("Go", "Rust") })
  } else {
    await post.reply(`Oi, ${post.author}!`)
  }
  await n.markRead()
})

// Comando simples nos comentários da comunidade.
client.on("commentCreate", async (comment) => {
  if (comment.isOwn || comment.content.trim() !== "!ping") return
  await comment.reply("pong")
})

client.on("gatewayError", (e) => console.error("Gateway:", e.message))
client.on("tokenInvalidated", () => process.exit(1))

await client.login(process.env.HAUZ_TOKEN)
