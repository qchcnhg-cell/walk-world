
// 获取页面元素
const menuToggle = document.getElementById("menuToggle");
const navLinks = document.getElementById("navLinks");

// 手机端导航菜单
menuToggle.addEventListener("click", function () {
    const isOpen = navLinks.classList.toggle("active");

    menuToggle.setAttribute("aria-expanded", isOpen);
    menuToggle.textContent = isOpen ? "✕" : "☰";
});

// 点击导航链接后关闭手机菜单
document.querySelectorAll(".nav-links a").forEach(function (link) {
    link.addEventListener("click", function () {
        navLinks.classList.remove("active");
        menuToggle.setAttribute("aria-expanded", "false");
        menuToggle.textContent = "☰";
    });
});

// 自动显示当前年份
document.getElementById("currentYear").textContent =
    new Date().getFullYear();

// 页面载入完成后的简单提示
console.log("Welcome to Walk World!");
