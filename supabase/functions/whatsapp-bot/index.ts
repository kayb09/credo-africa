import { serve } from "https://deno.land/std@0.168.0/http/server.ts"
import { createClient } from "https://esm.sh/@supabase/supabase-js@2"
import { authenticateTwilioWebhook, escapeXml } from "./security.mjs"

const supabaseUrl = "https://mfvhurvsgnzltkwvmoki.supabase.co"
const supabaseKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
const supabase = createClient(supabaseUrl, supabaseKey)

function reply(text) {
  return new Response(
    `<?xml version="1.0" encoding="UTF-8"?><Response><Message>${escapeXml(text)}</Message></Response>`,
    { headers: { "Content-Type": "text/xml" } }
  )
}

const categories = [
  "Food & Drinks", "Clothing", "Electronics",
  "Hair & Beauty", "Transport", "Hardware", "Other"
]

serve(async (req) => {
  const twilioSid = Deno.env.get("TWILIO_ACCOUNT_SID")
  const twilioToken = Deno.env.get("TWILIO_AUTH_TOKEN")
  const webhookUrl = Deno.env.get("TWILIO_WEBHOOK_URL")
  if (!twilioSid || !twilioToken || !webhookUrl) {
    return new Response("Service unavailable", { status: 503 })
  }
  const form = await authenticateTwilioWebhook(req, { authToken: twilioToken, webhookUrl })
  if (!form) return new Response("Forbidden", { status: 403 })
  const body = form.get("Body")?.toString().trim() || ""
  const from = form.get("From")?.toString() || ""
  const phone = from.replace("whatsapp:", "")
  const numMedia = parseInt(form.get("NumMedia")?.toString() || "0")
  const lowerBody = body.toLowerCase()

  if (["hi","hello","start","/start","hey","help"].includes(lowerBody)) {
    await supabase.from("bot_sessions").delete().eq("phone", phone)
    await supabase.from("bot_sessions").insert({ phone, step: 1, data: {} })
    return reply("Welcome! Let's build your financial identity. What is your business name?")
  }

  if (lowerBody.startsWith("sales")) {
    const parts = body.split(/\s+/)
    const amount = parseFloat(parts[1])
    if (isNaN(amount)) return reply("Please enter a valid amount. Example: SALES 3200")
    let entryDate = new Date().toISOString().split('T')[0]
    if (parts[2] === "yesterday") {
      const yesterday = new Date()
      yesterday.setDate(yesterday.getDate() - 1)
      entryDate = yesterday.toISOString().split('T')[0]
    } else if (parts[2]) {
      entryDate = parts[2]
    }
    const { data: ownerData } = await supabase.from("owners").select("id").eq("phone", phone).single()
    const { data: business } = await supabase.from("businesses").select("id, business_name").eq("owner_id", ownerData?.id).single()
    if (!business) return reply("You need to complete onboarding first. Reply ONBOARD to start.")
    await supabase.from("revenue_entries").insert({ business_id: business.id, amount, entry_date: entryDate, source: 'whatsapp' })
    await supabase.from("activity_history").insert({ business_id: business.id, activity_type: 'sales_reported', metadata: { amount, date: entryDate } })
    return reply(`✅ Sales of R${amount} recorded for ${entryDate}. Keep going! Reply STATUS to view your activity summary.`)
  }

  if (lowerBody.startsWith("weekly")) {
    const amount = parseFloat(body.split(/\s+/)[1])
    if (isNaN(amount)) return reply("Example: WEEKLY 18000")
    const { data: ownerData } = await supabase.from("owners").select("id").eq("phone", phone).single()
    const { data: business } = await supabase.from("businesses").select("id").eq("owner_id", ownerData?.id).single()
    if (!business) return reply("Complete onboarding first. Reply ONBOARD.")
    await supabase.from("businesses").update({ monthly_revenue: amount * 4 }).eq("id", business.id)
    await supabase.from("activity_history").insert({ business_id: business.id, activity_type: 'weekly_sales_reported', metadata: { amount } })
    return reply(`📊 Weekly sales of R${amount} saved. Your business activity record has been updated.`)
  }

  if (lowerBody === "receipt") {
    return reply("Photo receipt uploads are temporarily paused while Credo completes its consent and data-retention controls. You can still record the amount with EXPENSE 500 stock or STOCK 2000.")
  }

  if (lowerBody.startsWith("expense")) {
    const parts = body.split(/\s+/)
    const amount = parseFloat(parts[1])
    if (isNaN(amount)) return reply("Example: EXPENSE 500 transport")
    const category = parts.slice(2).join(" ") || "other"
    const { data: ownerData } = await supabase.from("owners").select("id").eq("phone", phone).single()
    const { data: business } = await supabase.from("businesses").select("id").eq("owner_id", ownerData?.id).single()
    if (!business) return reply("Complete onboarding first. Reply ONBOARD.")
    await supabase.from("expense_entries").insert({ business_id: business.id, amount, category, expense_date: new Date().toISOString().split('T')[0] })
    await supabase.from("activity_history").insert({ business_id: business.id, activity_type: 'expense_recorded', metadata: { amount, category } })
    return reply(`💸 Expense of R${amount} (${category}) recorded.`)
  }

  if (lowerBody.startsWith("stock")) {
    const amount = parseFloat(body.split(/\s+/)[1])
    if (isNaN(amount)) return reply("Example: STOCK 2000")
    const { data: ownerData } = await supabase.from("owners").select("id").eq("phone", phone).single()
    const { data: business } = await supabase.from("businesses").select("id").eq("owner_id", ownerData?.id).single()
    if (!business) return reply("Complete onboarding first. Reply ONBOARD.")
    await supabase.from("expense_entries").insert({ business_id: business.id, amount, category: "stock", expense_date: new Date().toISOString().split('T')[0] })
    await supabase.from("activity_history").insert({ business_id: business.id, activity_type: 'stock_purchased', metadata: { amount } })
    return reply(`📦 Stock purchase of R${amount} logged.`)
  }

  if (lowerBody === "status") {
    const { data: owner } = await supabase.from("owners").select("id").eq("phone", phone).single()
    if (!owner) return reply("You have not started onboarding yet. Reply ONBOARD to begin.")
    const { data: business } = await supabase.from("businesses").select("id, business_name, location, monthly_revenue, created_at").eq("owner_id", owner.id).single()
    if (!business) return reply("Onboarding incomplete. Reply ONBOARD to continue.")
    const { count: salesCount } = await supabase.from("revenue_entries").select("*", { count: "exact", head: true }).eq("business_id", business.id)
    const { count: receiptCount } = await supabase.from("supplier_records").select("*", { count: "exact", head: true }).eq("business_id", business.id)
    return reply(
      `CREDO ACTIVITY SUMMARY\n\n${business.business_name}\n${business.location || ""}\n\nSales entries: ${salesCount}\nSupplier receipts: ${receiptCount}\n\nThese are merchant-submitted records. They are not independently verified and are not a credit score or lending decision.\n\nSend SALES, WEEKLY, EXPENSE or STOCK to add an activity record.\nReply UPDATE for a daily report flow.`
    )
  }
  }

  let { data: session } = await supabase.from("bot_sessions").select("*").eq("phone", phone).single()
  if (!session) {
    await supabase.from("bot_sessions").insert({ phone, step: 1, data: {} })
    session = { step: 1, data: {} }
  }

  const step = session.step
  const data = session.data || {}

  if (session.step >= 6 && session.step <= 9) {
    await supabase.from("bot_sessions").update({ step: 10 }).eq("phone", phone)
    return reply("Photo and receipt uploads are temporarily paused while Credo completes its consent and data-retention controls. Reply SKIP to create your basic profile.")
  }

  if (lowerBody === "onboard") {
    await supabase.from("bot_sessions").delete().eq("phone", phone)
    await supabase.from("bot_sessions").insert({ phone, step: 1, data: {} })
    return reply("Great! Let's begin. What is your business name?")
  }

  switch (step) {
    case 1:
      if (!body) return reply("Please enter your business name.")
      data.businessName = body
      await supabase.from("bot_sessions").update({ step: 2, data }).eq("phone", phone)
      return reply("Good. What is your full name?")
    case 2:
      if (!body) return reply("Please enter your full name.")
      data.fullName = body
      await supabase.from("bot_sessions").update({ step: 3, data }).eq("phone", phone)
      return reply(`Hi ${body}! Pick a category:\n1. Food & Drinks\n2. Clothing\n3. Electronics\n4. Hair & Beauty\n5. Transport\n6. Hardware\n7. Other`)
    case 3: {
      const ci = parseInt(body) - 1
      if (isNaN(ci) || ci < 0 || ci >= categories.length) return reply("Reply with a number 1-7.")
      data.category = categories[ci]
      await supabase.from("bot_sessions").update({ step: 4, data }).eq("phone", phone)
      return reply(`Category: ${data.category}. Where do you trade?`)
    }
    case 4:
      if (!body) return reply("Please enter your location.")
      data.location = body
      await supabase.from("bot_sessions").update({ step: 5, data }).eq("phone", phone)
      return reply("How many years have you been operating?")
    case 5: {
      const yrs = parseInt(body)
      if (isNaN(yrs) || yrs < 0 || yrs > 100) return reply("Enter the number of years, from 0 to 100.")
      data.yearsOperating = yrs
      await supabase.from("bot_sessions").update({ step: 10, data }).eq("phone", phone)
      return reply("Thank you. For now, Credo is collecting only your basic business profile. ID documents, selfies, stall photos and receipt images are paused while consent and data-retention controls are completed. Reply SKIP to create your basic profile.")
    }
    case 10: {
      if (lowerBody !== "skip" || numMedia > 0) {
        return reply("Photo and receipt uploads are temporarily paused. Reply SKIP to create your basic profile without uploading images.")
      }
      const { data: existingOwner, error: lookupError } = await supabase.from("owners").select("id").eq("phone", phone).maybeSingle()
      if (lookupError) return reply("Credo could not safely check this WhatsApp number. Contact support before creating another profile.")
      if (existingOwner) {
        await supabase.from("bot_sessions").delete().eq("phone", phone)
        return reply("A Credo owner profile already exists for this WhatsApp number. Do not create another profile. Contact support for account access or reviewed recovery.")
      }
      const { data: newOwner, error: ownerError } = await supabase.from("owners").insert({ phone, full_name: data.fullName }).select("id").single()
      if (ownerError || !newOwner) return reply("We could not safely create your owner profile. Contact Credo support before trying again.")
      const { data: newBiz, error: businessError } = await supabase.from("businesses").insert({
        business_name: data.businessName, business_type: data.category, location: data.location,
        monthly_revenue: 0, age_years: data.yearsOperating, employee_count: 1, has_bank_account: false, owner_id: newOwner.id
      }).select("id").single()
      if (businessError || !newBiz) {
        return reply("Your owner profile was created, but the business profile did not finish. Do not retry or create another account. Contact Credo support so the existing profile can be reviewed.")
      }
      await supabase.from("activity_history").insert({ business_id: newBiz.id, activity_type: "onboarding_completed", metadata: { phone } })
      await supabase.from("bot_sessions").delete().eq("phone", phone)
      return reply("Your basic Credo business profile is ready. Send SALES, WEEKLY, EXPENSE or STOCK to record activity. Reply STATUS for a summary.")
    }
    default:
      return reply("I didn't understand. Reply HELP for options.")
  }
})
