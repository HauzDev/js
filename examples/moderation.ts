import { Client, HauzAPIError, ErrorCodes } from "../src"

const client = new Client({ gateway: false })
await client.login(process.env.HAUZ_TOKEN)

const sala = client.communities.resolve("sala")
try {
  for (const report of await sala.moderation.fetchReports({ status: "OPEN" })) {
    await sala.moderation.hidePost(report.postId)
    await sala.moderation.resolveReport(report.id, "RESOLVED", "Removido pelo bot")
  }
} catch (err) {
  if (err instanceof HauzAPIError && err.code === ErrorCodes.CommunityForbidden) {
    console.error("O app precisa da permissão 'Apagar postagens de outros'.")
  } else throw err
}
client.destroy()
