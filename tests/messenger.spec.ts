import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test("fictional Messenger supports multilingual threads, privacy and keyboard actions", async ({page}, info)=>{
  test.setTimeout(60000);
  const calls:string[]=[];
  page.on("request",request=>{if(request.url().includes("/api/messenger")) calls.push(request.url());});
  await page.goto("/demo/messenger");
  const language=page.getByRole("combobox");
  await language.selectOption("mr");
  await expect(page.getByText("मी रंगीत पेन्सिली घेऊन येतो.")).toBeVisible();
  await page.mouse.move(0,0);
  await language.blur();
  const initial=page.viewportSize()!;
  if(info.project.name==="desktop") await page.setViewportSize({width:1920,height:1080});
  await page.screenshot({path:"docs/screenshots/messenger-mr-"+info.project.name+".png"});
  await page.setViewportSize(initial);
  const scan=await new AxeBuilder({page}).withTags(["wcag2a","wcag2aa","wcag21a","wcag21aa"]).analyze();
  expect(scan.violations.map(v=>[v.id,v.nodes.map(n=>n.target)])).toEqual([]);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width);
  await language.selectOption("hi");
  await expect(page.getByPlaceholder("संदेश लिखें")).toBeVisible();
  await language.selectOption("en");
  const composer=page.getByPlaceholder("Write a message");
  await composer.fill("Call 90000 12345");
  await composer.press("Enter");
  await expect(page.getByText(/Remove contact details/)).toBeVisible();
  await page.getByRole("button",{name:"Reply",exact:true}).first().click();
  await composer.fill("Can we work in pairs?");
  await composer.press("Enter");
  const last=page.getByRole("article").last();
  await expect(last.locator("blockquote")).toContainText("science notebooks");
  await last.getByRole("button",{name:"More actions"}).click();
  await last.getByRole("button",{name:/Thanks/}).click();
  await expect(last.getByRole("button",{name:"Thanks"})).toHaveAttribute("aria-pressed","true");
  await page.getByRole("button",{name:"Pinned"}).click();
  await expect(page.getByRole("article")).toHaveCount(1);
  await page.getByPlaceholder("Search messages").fill("nothing");
  await expect(page.getByText("No messages here yet")).toBeVisible();
  if(info.project.name==="mobile") await page.getByRole("button",{name:"Back"}).click();
  await page.getByRole("button",{name:"Notifications"}).click();
  await page.getByRole("button",{name:/School announcements/}).click();
  await expect(page.getByText("Only staff can post here")).toBeVisible();
  await expect(composer).toHaveCount(0);
  expect(calls).toEqual([]);
});

test("school messenger requires a session for history, files and signals",async({request,page})=>{
  await page.goto("/school/messenger");
  await expect(page).toHaveURL(/sign-in/);
  expect((await request.get("/api/messenger/events")).status()).toBe(401);
  for(const op of ["rooms","history","send","download","family"]){
    const data={op,args:{}};
    expect((await request.post("/api/messenger",{data})).status()).toBe(401);
    expect((await request.post("/api/messenger",{data,headers:{"sec-fetch-site":"cross-site"}})).status()).toBe(403);
  }
});