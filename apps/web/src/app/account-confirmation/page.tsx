export const metadata = { title: '灵屿 · 邮箱确认' };

export default function AccountConfirmationPage() {
  return (
    <main className="grid min-h-screen place-items-center bg-[#f8f5ed] p-6 text-[#201e2b]">
      <section className="grid w-full max-w-sm gap-4">
        <span className="font-pixel text-lg">灵屿</span>
        <h1 className="text-3xl font-semibold">返回灵屿登录</h1>
        <p className="text-sm leading-7 text-[#645e6b]">
          如果邮件链接已完成确认，就可以回到灵屿App，用注册时填写的邮箱和密码登录。如果链接已过期，请在App里重新发送确认邮件。
        </p>
      </section>
    </main>
  );
}
