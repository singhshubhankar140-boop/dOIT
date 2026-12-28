const $=s=>document.querySelector(s);
const toast=t=>{const e=$("#toast");e.textContent=t;e.classList.add("show");setTimeout(()=>e.classList.remove("show"),2600)};
let auth=null,db=null,user=null,registerMode=false,stopFeed=null,stopChats=null,stopMessages=null,stopGroups=null,stopGroupMessages=null,currentChat=null,currentGroup=null;
const esc=s=>String(s||"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const initials=s=>(String(s||"D").trim()[0]||"D").toUpperCase();
function showError(m){$("#authError").textContent=m}
function setAuthMode(reg){registerMode=reg;$("#authTitle").textContent=reg?"Create your account":"Welcome back";$("#authSubmit").textContent=reg?"Register":"Login";$("#nameWrap").classList.toggle("hidden",!reg);$("#authSwitchText").textContent=reg?"पहले से अकाउंट है?":"नया अकाउंट बनाना है?";$("#authSwitch").textContent=reg?"Login":"Register";$("#authPassword").autocomplete=reg?"new-password":"current-password";showError("")}
function initFirebase(){
 try{
  if(!window.firebase||!window.firebaseConfig)throw new Error("Firebase SDK/config नहीं मिला।");
  if(!firebase.apps.length)firebase.initializeApp(window.firebaseConfig);
  auth=firebase.auth();db=firebase.firestore();
  auth.onAuthStateChanged(async u=>{
   user=u||null;
   $("#authScreen").classList.toggle("hidden",!!u);
   if(u){await ensureUser(u);renderUser();startFeed();startChatList();startGroups();}else{cleanup();$("#topName").textContent="Guest";}
  });
 }catch(e){$("#authScreen").classList.remove("hidden");showError("Firebase setup अधूरा है: "+e.message)}
}
async function ensureUser(u){
 const ref=db.collection("users").doc(u.uid),snap=await ref.get();
 if(!snap.exists)await ref.set({uid:u.uid,name:u.displayName||u.email.split("@")[0],email:u.email.toLowerCase(),createdAt:firebase.firestore.FieldValue.serverTimestamp()},{merge:true});
}
function renderUser(){
 const n=user.displayName||user.email.split("@")[0],ch=initials(n);
 $("#topName").textContent=n;$("#topAvatar").textContent=ch;$("#helloName").textContent=n;$("#postAvatar").textContent=ch;$("#profileAvatar").textContent=ch;$("#profileName").textContent=n;$("#profileEmail").textContent=user.email||"";
}
function cleanup(){[stopFeed,stopChats,stopMessages,stopGroups,stopGroupMessages].forEach(x=>{if(x)x()});stopFeed=stopChats=stopMessages=stopGroups=stopGroupMessages=null}
$("#authSwitch").addEventListener("click",()=>setAuthMode(!registerMode));
$("#authForm").addEventListener("submit",async e=>{
 e.preventDefault();showError("");const email=$("#authEmail").value.trim().toLowerCase(),password=$("#authPassword").value,name=$("#authName").value.trim();
 $("#authSubmit").disabled=true;
 try{
  if(registerMode){if(!name)throw new Error("अपना नाम लिखें।");const cred=await auth.createUserWithEmailAndPassword(email,password);await cred.user.updateProfile({displayName:name});await db.collection("users").doc(cred.user.uid).set({uid:cred.user.uid,name,email,createdAt:firebase.firestore.FieldValue.serverTimestamp()});toast("अकाउंट बन गया!");}
  else{await auth.signInWithEmailAndPassword(email,password);toast("Login सफल!")}
 }catch(err){showError(errorText(err))}
 finally{$("#authSubmit").disabled=false}
});
function errorText(e){const c=e.code||"";if(c.includes("auth/email-already-in-use"))return"यह Email पहले से रजिस्टर्ड है।";if(c.includes("auth/invalid-email"))return"Email सही नहीं है।";if(c.includes("auth/weak-password"))return"Password कम से कम 6 अक्षर का रखें।";if(c.includes("auth/invalid-credential")||c.includes("auth/wrong-password"))return"Email या Password गलत है।";if(c.includes("permission-denied"))return"Firebase Firestore Rules अनुमति नहीं दे रहे हैं।";if(c.includes("unavailable"))return"Internet या Firebase connection जाँचें।";return e.message||"कुछ गड़बड़ हुई।"}
document.querySelectorAll(".nav").forEach(b=>b.addEventListener("click",()=>{document.querySelectorAll(".nav").forEach(x=>x.classList.toggle("active",x===b));document.querySelectorAll(".page").forEach(x=>x.classList.toggle("active",x.id===b.dataset.page))}));
async function startFeed(){
 if(stopFeed)stopFeed();
 stopFeed=db.collection("posts").orderBy("createdAt","desc").limit(60).onSnapshot(s=>{
  const host=$("#posts");host.innerHTML="";
  if(s.empty){host.innerHTML='<div class="empty"><b>अभी कोई पोस्ट नहीं</b><p>अपनी पहली पोस्ट साझा करें।</p></div>';return}
  s.forEach(d=>{const p=d.data(),liked=(p.likes||[]).includes(user.uid),el=document.createElement("article");el.className="post";el.innerHTML='<div class="postHead"><div class="avatar">'+esc(initials(p.name))+'</div><div><b>'+esc(p.name||"Member")+'</b><small>'+esc(p.email||"dOIT member")+'</small></div></div><p>'+esc(p.text)+'</p>'+(p.imageData||p.imageUrl?'<img class="postImage" src="'+esc(p.imageData||p.imageUrl)+'" alt="Post photo" loading="lazy">':'')+'<div class="postActions"><button data-like="'+d.id+'">'+(liked?"♥ Liked":"♡ Like")+' · '+(p.likes||[]).length+'</button><span>Community post</span></div>';host.append(el)});
 },e=>toast(errorText(e)));
}
async function compressPhoto(file){
 if(!file.type.startsWith("image/"))throw new Error("केवल फोटो अपलोड करें।");
 const data=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(new Error("फोटो पढ़ी नहीं जा सकी।"));reader.readAsDataURL(file)});
 const img=await new Promise((resolve,reject)=>{const el=new Image();el.onload=()=>resolve(el);el.onerror=()=>reject(new Error("फोटो खुल नहीं सकी।"));el.src=data});
 const canvas=document.createElement("canvas");let scale=Math.min(1,1280/Math.max(img.width,img.height));canvas.width=Math.round(img.width*scale);canvas.height=Math.round(img.height*scale);
 const ctx=canvas.getContext("2d");ctx.drawImage(img,0,0,canvas.width,canvas.height);
 let quality=.78,out=canvas.toDataURL("image/jpeg",quality);
 while(out.length>620000&&quality>.35){quality-=.08;out=canvas.toDataURL("image/jpeg",quality)}
 if(out.length>620000)throw new Error("यह फोटो बहुत बड़ी है। छोटी फोटो चुनें।");
 return out;
}
$("#postBtn").addEventListener("click",async()=>{
 const text=$("#postInput").value.trim(),file=$("#postImage").files[0];if(!text&&!file)return toast("पोस्ट में टेक्स्ट या फोटो जोड़ें।");if(!user)return;
 $("#postBtn").disabled=true;
 try{const imageData=file?await compressPhoto(file):"";await db.collection("posts").add({uid:user.uid,name:user.displayName||user.email.split("@")[0],email:user.email,text,imageData,likes:[],createdAt:firebase.firestore.FieldValue.serverTimestamp()});$("#postInput").value="";$("#postImage").value="";toast("पोस्ट साझा हो गई।")}
 catch(e){toast(errorText(e))}finally{$("#postBtn").disabled=false}
});
document.addEventListener("click",async e=>{
 const id=e.target.dataset.like;if(!id)return;
 try{const ref=db.collection("posts").doc(id);await db.runTransaction(async tx=>{const s=await tx.get(ref);if(!s.exists)return;const likes=s.data().likes||[],next=likes.includes(user.uid)?likes.filter(x=>x!==user.uid):[...likes,user.uid];tx.update(ref,{likes:next})})}catch(err){toast(errorText(err))}
});
function chatId(a,b){return[a,b].sort().join("_")}
function startChatList(){
 if(stopChats)stopChats();
 stopChats=db.collection("chats").where("participants","array-contains",user.uid).onSnapshot(s=>{
  const host=$("#chatList");host.innerHTML="";
  if(s.empty){host.innerHTML='<div class="empty"><b>अभी कोई चैट नहीं</b><p>ऊपर Email डालकर बातचीत शुरू करें।</p></div>';return}
  s.forEach(d=>{const x=d.data(),other=(x.participantInfo||{})[user.uid===x.participants[0]?x.participants[1]:x.participants[0]]||"Member";const el=document.createElement("div");el.className="listItem";el.innerHTML='<div><b>'+esc(other)+'</b><div class="muted tiny">'+esc(x.lastMessage||"बातचीत शुरू करें")+'</div></div><button data-open-chat="'+d.id+'">Open</button>';host.append(el)})
 },e=>toast(errorText(e)));
}
async function openChat(id,otherName){
 currentChat=id;$("#chatRoom").classList.remove("hidden");$("#chatList").classList.add("hidden");$("#chatWith").textContent=otherName||"Chat";
 if(stopMessages)stopMessages();
 stopMessages=db.collection("chats").doc(id).collection("messages").orderBy("createdAt","asc").limit(150).onSnapshot(s=>{const h=$("#messages");h.innerHTML="";s.forEach(d=>{const m=d.data(),el=document.createElement("div");el.className="bubble"+(m.uid===user.uid?" mine":"");el.innerHTML=esc(m.text)+'<small>'+esc(m.name||"Member")+'</small>';h.append(el)});h.scrollTop=h.scrollHeight},e=>toast(errorText(e)));
}
$("#startChat").addEventListener("click",async()=>{
 const email=$("#chatEmail").value.trim().toLowerCase();if(!email)return toast("Email डालें।");
 try{const s=await db.collection("users").where("email","==",email).limit(1).get();if(s.empty)return toast("इस Email से कोई dOIT सदस्य नहीं मिला।");const other=s.docs[0].data();if(other.uid===user.uid)return toast("आप खुद से चैट नहीं कर सकते।");const id=chatId(user.uid,other.uid),ref=db.collection("chats").doc(id);await ref.set({participants:[user.uid,other.uid],participantInfo:{[user.uid]:user.displayName||user.email,[other.uid]:other.name||other.email},lastMessage:"",updatedAt:firebase.firestore.FieldValue.serverTimestamp()},{merge:true});$("#chatEmail").value="";openChat(id,other.name||other.email)}catch(e){toast(errorText(e))}
});
$("#chatList").addEventListener("click",e=>{const id=e.target.dataset.openChat;if(id){const row=e.target.closest(".listItem");openChat(id,row?.querySelector("b")?.textContent)}});
$("#backChats").addEventListener("click",()=>{if(stopMessages)stopMessages();stopMessages=null;currentChat=null;$("#chatRoom").classList.add("hidden");$("#chatList").classList.remove("hidden")});
async function sendChatMessage(){
 const text=$("#messageInput").value.trim();if(!text||!currentChat)return;
 try{const ref=db.collection("chats").doc(currentChat);await ref.collection("messages").add({uid:user.uid,name:user.displayName||user.email.split("@")[0],text,createdAt:firebase.firestore.FieldValue.serverTimestamp()});await ref.set({lastMessage:text,updatedAt:firebase.firestore.FieldValue.serverTimestamp()},{merge:true});$("#messageInput").value=""}catch(e){toast(errorText(e))}
}
$("#sendMessage").addEventListener("click",sendChatMessage);$("#messageInput").addEventListener("keydown",e=>{if(e.key==="Enter")sendChatMessage()});
function startGroups(){
 if(stopGroups)stopGroups();
 stopGroups=db.collection("groups").where("members","array-contains",user.uid).onSnapshot(s=>{
  const h=$("#groupsList");h.innerHTML="";if(s.empty){h.innerHTML='<div class="empty"><b>अभी कोई Group नहीं</b><p>अपना पहला Group बनाएँ।</p></div>';return}
  s.forEach(d=>{const g=d.data(),el=document.createElement("div");el.className="listItem";el.innerHTML='<div><b>'+esc(g.name)+'</b><div class="muted tiny">'+(g.members||[]).length+' members</div></div><button data-open-group="'+d.id+'">Open</button>';h.append(el)})
 },e=>toast(errorText(e)));
}
$("#createGroup").addEventListener("click",async()=>{
 const name=$("#groupName").value.trim();if(!name)return toast("Group का नाम लिखें।");
 try{const ref=await db.collection("groups").add({name,owner:user.uid,members:[user.uid],createdAt:firebase.firestore.FieldValue.serverTimestamp()});$("#groupName").value="";openGroup(ref.id,name);toast("Group बन गया।")}catch(e){toast(errorText(e))}
});
$("#groupsList").addEventListener("click",e=>{const id=e.target.dataset.openGroup;if(id){const n=e.target.closest(".listItem")?.querySelector("b")?.textContent;openGroup(id,n)}});
function openGroup(id,name){
 currentGroup=id;$("#groupRoom").classList.remove("hidden");$("#groupsList").classList.add("hidden");$("#groupTitle").textContent=name||"Group";
 if(stopGroupMessages)stopGroupMessages();
 stopGroupMessages=db.collection("groups").doc(id).collection("messages").orderBy("createdAt","asc").limit(150).onSnapshot(s=>{const h=$("#groupMessages");h.innerHTML="";s.forEach(d=>{const m=d.data(),el=document.createElement("div");el.className="bubble"+(m.uid===user.uid?" mine":"");el.innerHTML=esc(m.text)+'<small>'+esc(m.name||"Member")+'</small>';h.append(el)});h.scrollTop=h.scrollHeight},e=>toast(errorText(e)));
}
$("#backGroups").addEventListener("click",()=>{if(stopGroupMessages)stopGroupMessages();stopGroupMessages=null;currentGroup=null;$("#groupRoom").classList.add("hidden");$("#groupsList").classList.remove("hidden")});
async function sendGroupMessage(){const text=$("#groupMessageInput").value.trim();if(!text||!currentGroup)return;try{await db.collection("groups").doc(currentGroup).collection("messages").add({uid:user.uid,name:user.displayName||user.email.split("@")[0],text,createdAt:firebase.firestore.FieldValue.serverTimestamp()});$("#groupMessageInput").value=""}catch(e){toast(errorText(e))}}
$("#sendGroupMessage").addEventListener("click",sendGroupMessage);$("#groupMessageInput").addEventListener("keydown",e=>{if(e.key==="Enter")sendGroupMessage()});
$("#logout").addEventListener("click",()=>auth.signOut());
initFirebase();