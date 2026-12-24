import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function POST(request: Request) {
 const supabase=await createClient();
 if(!supabase)return NextResponse.redirect(new URL("/login",request.url),303);
 const {data:{user}}=await supabase.auth.getUser();
 if(!user)return NextResponse.redirect(new URL("/login",request.url),303);
 await supabase.from("notifications").update({read_at:new Date().toISOString()}).eq("recipient_id",user.id).is("read_at",null);
 return NextResponse.redirect(new URL("/account#notifications",request.url),303);
}
